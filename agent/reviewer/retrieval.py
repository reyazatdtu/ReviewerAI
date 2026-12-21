"""Atomic per-repository source snapshots with in-process or pgvector search."""

import hashlib
import math
import os
import re
from collections import Counter
from dataclasses import dataclass
from urllib.parse import quote, urlsplit

import httpx
import psycopg

from .connectors import request_json

DIMENSIONS = 384
MAX_CHUNKS = 4_000
DEMO = "demo/payments"
LOCAL = "local-feature-hash"
NEURAL = "ollama/all-minilm"

# The offline fallback captures identifiers and a small engineering vocabulary.
# It makes no model calls. Use the neural provider for open-ended paraphrases.
_GROUPS = (
    "auth authentication authenticate login signin oauth",
    "permission authorize authorization rbac access",
    "payment billing transaction checkout charge",
    "fail failure failed outage error exception incident",
    "deploy deployed deployment release rollout",
    "timeout latency slow deadline duration",
    "retry retries retrying backoff",
    "duplicate idempotent idempotency deduplication",
    "db database sql postgres postgresql",
    "delete deletion remove removal",
    "test testing testcase spec",
    "docs documentation readme guide runbook",
    "pr pull review reviewer",
)
_CONCEPT = {word: group.split()[0] for group in _GROUPS for word in group.split()}
_STOP = frozenset(
    [
        "with",
        "where",
        "what",
        "when",
        "this",
        "into",
        "then",
        "for",
        "the",
        "and",
        "how",
        "why",
        "does",
        "from",
        "are",
        "should",
        "const",
        "let",
        "function",
        "return",
        "true",
        "false",
        "none",
        "import",
        "export",
        "def",
        "var",
        "new",
        "class",
    ]
)


def _local(text: str) -> list[float]:
    words = re.sub(r"([a-z\d])([A-Z])", r"\1 \2", text).lower()
    counts = Counter()
    for word in re.findall(r"[^\W_]{2,}", words):
        if word in _STOP:
            continue
        stem = word.removesuffix("s") if len(word) > 4 else word
        counts[_CONCEPT.get(stem, _CONCEPT.get(word, stem))] += 1
    vector = [0.0] * DIMENSIONS
    for term, count in counts.items():
        digest = hashlib.blake2b(term.encode(), digest_size=4).digest()
        bucket = int.from_bytes(digest[:3]) % DIMENSIONS
        sign = 1 if digest[-1] & 1 else -1
        vector[bucket] += sign * (1 + math.log(count))
    return _unit(vector)


def _unit(vector: list[float]) -> list[float]:
    if len(vector) != DIMENSIONS:
        raise ValueError("The embedding provider must produce 384-dimensional vectors.")
    norm = math.hypot(*vector)
    if not math.isfinite(norm):
        raise ValueError("Non-finite embedding.")
    return [value / norm for value in vector] if norm else vector


def _embed(url: str, inputs: list[str]) -> list[list[float]]:
    if not url:
        return [_local(text) for text in inputs]
    origin = urlsplit(url)
    if (
        origin.scheme not in {"http", "https"}
        or not origin.hostname
        or origin.username is not None
        or origin.query
        or origin.fragment
    ):
        raise ValueError("OLLAMA_URL must be a trusted HTTP(S) model endpoint.")
    vectors = []
    with httpx.Client(base_url=url, timeout=45, trust_env=False, follow_redirects=False) as client:
        for offset in range(0, len(inputs), 32):
            batch = inputs[offset : offset + 32]
            values = request_json(
                client, "api/embed", body={"model": "all-minilm", "input": batch}
            )["embeddings"]
            if len(values) != len(batch):
                raise ValueError("Incomplete embedding batch.")
            vectors.extend(_unit(vector) for vector in values)
    return vectors


@dataclass(frozen=True)
class Chunk:
    path: str
    start: int
    text: str
    revision: str

    def evidence(self, repo: str, score: float) -> dict:
        docs = self.path.lower().endswith((".md", ".mdx", ".rst", ".txt", ".adoc", "readme"))
        result = {
            "kind": "docs" if docs else "code",
            "source": self.path,
            "text": self.text,
            "start_line": self.start,
            "score": round(max(0, min(score, 1)), 4),
        }
        if repo != DEMO:
            result["url"] = (
                f"https://github.com/{quote(repo)}/blob/{quote(self.revision)}/"
                f"{quote(self.path)}#L{self.start}"
            )
        return result


def _chunks(path: str, source: str, revision: str):
    """Keep original line numbers, overlap adjacent sections, bound long lines."""
    lines = source.splitlines()
    start = 0
    while start < len(lines):
        end = start
        length = 0
        while end < min(start + 48, len(lines)):
            size = len(lines[end]) + 1
            if end > start and length + size > 1_600:
                break
            length += size
            end += 1
        text = "\n".join(lines[start:end])
        for offset in range(0, len(text), 1_600):
            part = text[offset : offset + 1_600]
            if part.strip():
                yield Chunk(path, start + 1, part, revision)
        if end == len(lines):
            break
        start = end - min(5, (end - start) // 4)


class Index:
    def __init__(self):
        self.dsn = os.getenv("DATABASE_URL")
        self.ollama = os.getenv("OLLAMA_URL", "").strip()
        self._memory = {}
        if self.dsn:
            with psycopg.connect(self.dsn, connect_timeout=5) as db:
                db.execute("SELECT pg_advisory_xact_lock(hashtext('reviewer_chunks'))")
                db.execute("CREATE EXTENSION IF NOT EXISTS vector")
                db.execute("""
                    CREATE TABLE IF NOT EXISTS reviewer_chunks (
                        repo text NOT NULL, provider text NOT NULL, ordinal int NOT NULL,
                        path text NOT NULL, line_number int NOT NULL, snippet text NOT NULL,
                        revision text NOT NULL, embedding vector(384) NOT NULL,
                        PRIMARY KEY (repo, ordinal)
                    )
                """)

    def _provider(self, repo: str) -> str:
        return NEURAL if self.ollama and repo != DEMO else LOCAL

    def indexed(self, repo: str) -> bool:
        provider = self._provider(repo)
        if not self.dsn:
            return bool(self._memory.get((repo, provider)))
        with psycopg.connect(self.dsn, connect_timeout=5) as db:
            return (
                db.execute(
                    "SELECT 1 FROM reviewer_chunks WHERE repo=%s AND provider=%s LIMIT 1",
                    (repo, provider),
                ).fetchone()
                is not None
            )

    def replace(self, repo: str, files: dict[str, str], *, revision: str = "HEAD") -> dict:
        provider = self._provider(repo)
        chunks = []
        for path, source in sorted(files.items()):
            if "\x00" in source:
                continue
            for chunk in _chunks(path, source, revision):
                chunks.append(chunk)
                if len(chunks) > MAX_CHUNKS:
                    raise ValueError("Index exceeds 4,000 chunks. Previous snapshot retained.")
        if not chunks:
            raise ValueError("No indexable content. Previous snapshot retained.")
        vectors = _embed(
            self.ollama if provider == NEURAL else "",
            [f"{c.path}\n{c.text}" for c in chunks],
        )
        rows = [(c, v) for c, v in zip(chunks, vectors, strict=True) if any(v)]
        if not rows:
            raise ValueError("No searchable embeddings. Previous snapshot retained.")

        # Build first. Readers see either the previous snapshot or the complete new one.
        if self.dsn:
            with psycopg.connect(self.dsn, connect_timeout=5) as db:
                db.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (repo,))
                db.execute("DELETE FROM reviewer_chunks WHERE repo=%s", (repo,))
                with db.cursor() as cursor:
                    cursor.executemany(
                        """INSERT INTO reviewer_chunks
                           (repo, provider, ordinal, path, line_number, snippet, revision, embedding)
                           VALUES (%s,%s,%s,%s,%s,%s,%s,%s::vector)""",
                        (
                            (
                                repo,
                                provider,
                                i,
                                c.path,
                                c.start,
                                c.text,
                                c.revision,
                                str(v),
                            )
                            for i, (c, v) in enumerate(rows)
                        ),
                    )
        else:
            self._memory[repo, provider] = rows
        return {
            "files": len({c.path for c, _ in rows}),
            "chunks": len(rows),
            "provider": provider,
        }

    def search(self, repo: str, query: str, limit: int = 8) -> list[dict]:
        if not query.strip() or not 1 <= limit <= 100 or not self.indexed(repo):
            return []
        provider = self._provider(repo)
        vector = _embed(self.ollama if provider == NEURAL else "", [query[:2_000]])[0]
        if not any(vector):
            return []
        if self.dsn:
            with psycopg.connect(self.dsn, connect_timeout=5) as db:
                matches = db.execute(
                    """SELECT path, line_number, snippet, revision, embedding <=> %s::vector AS distance
                       FROM reviewer_chunks WHERE repo=%s AND provider=%s
                       ORDER BY distance, ordinal LIMIT %s""",
                    (str(vector), repo, provider, limit),
                ).fetchall()
            ranked = [(Chunk(*row[:4]), 1 - row[4]) for row in matches]
        else:
            ranked = sorted(
                ((c, math.sumprod(v, vector)) for c, v in self._memory[repo, provider]),
                key=lambda pair: pair[1],
                reverse=True,
            )[:limit]
        return [c.evidence(repo, score) for c, score in ranked if score > 0.0001]
