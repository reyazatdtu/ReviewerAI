"""Read-only, scoped evidence sources and one explicit GitHub publication method."""

import base64
import json
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import PurePosixPath

import httpx

MAX_RESPONSE = 8 * 1024 * 1024
MAX_FILE = 256 * 1024
MAX_FILES = 300
MAX_SOURCE = 6 * 1024 * 1024
SOURCE_EXTENSIONS = frozenset(
    [
        ".py",
        ".pyi",
        ".js",
        ".ts",
        ".tsx",
        ".jsx",
        ".mjs",
        ".cjs",
        ".mts",
        ".cts",
        ".go",
        ".java",
        ".kt",
        ".scala",
        ".cs",
        ".rs",
        ".rb",
        ".php",
        ".swift",
        ".c",
        ".h",
        ".cpp",
        ".hpp",
        ".cc",
        ".sh",
        ".ps1",
        ".sql",
        ".graphql",
        ".proto",
        ".lua",
        ".dart",
        ".vue",
        ".svelte",
        ".css",
        ".scss",
        ".html",
        ".yaml",
        ".yml",
        ".json",
        ".toml",
        ".tf",
        ".md",
        ".mdx",
        ".rst",
        ".txt",
        ".adoc",
    ]
)
SKIP_DIRS = frozenset(
    [
        ".git",
        ".venv",
        "__pycache__",
        "node_modules",
        "dist",
        "build",
        "coverage",
        "vendor",
        "generated",
        ".next",
        "target",
        "secrets",
        ".aws",
        ".ssh",
        ".terraform",
    ]
)


def _eligible(path: str) -> bool:
    file = PurePosixPath(path.lower())
    if file.is_absolute() or ".." in file.parts or SKIP_DIRS.intersection(file.parts):
        return False
    if file.name in {"package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml"}:
        return False
    if re.search(r"^\.env|\.min\.|password|credential|secret|service[-_]?account", file.name):
        return False
    return file.suffix in SOURCE_EXTENSIONS or file.name in {
        "dockerfile",
        "makefile",
        "readme",
    }


def request_json(client: httpx.Client, path: str, *, params=None, body=None):
    """Do not follow redirects or propagate connector responses in error messages."""
    method = "GET" if body is None else "POST"
    try:
        with client.stream(method, path, params=params, json=body) as response:
            if not response.is_success:
                raise RuntimeError(f"Connector returned HTTP {response.status_code}.")
            data = bytearray()
            for chunk in response.iter_bytes(chunk_size=65536):
                data.extend(chunk)
                if len(data) > MAX_RESPONSE:
                    raise RuntimeError("Connector response exceeded 8 MiB.")
            return json.loads(data)
    except (httpx.HTTPError, ValueError, RecursionError):
        raise RuntimeError("Connector failed to return a valid response.") from None


def _rank(query: str, evidence: list[dict], limit: int = 5) -> list[dict]:
    # All ranking is local. Never interpolate untrusted prompts into JQL or GitHub queries.
    words = set(re.findall(r"[\w-]{3,}", query.lower()))

    def score(row):
        tokens = re.findall(r"[\w-]{3,}", row["text"].lower())
        return len(words.intersection(tokens))

    return sorted(evidence, key=score, reverse=True)[:limit]


def _number(value: int) -> int:
    if type(value) is not int or not 1 <= value <= 2_147_483_647:
        raise ValueError("Invalid issue or pull request number.")
    return value


def _sha(value: str) -> str:
    if not re.fullmatch(r"[0-9a-f]{40}", value):
        raise ValueError("Invalid GitHub revision.")
    return value


class GitHub:
    """The caller binds repo to the operator's configured repository."""

    def __init__(self, repo: str):
        if not re.fullmatch(r"[a-zA-Z0-9-]+/[\w.-]+", repo, re.ASCII) or repo.split("/")[1] in {
            ".",
            "..",
        }:
            raise ValueError("Expected owner/repository.")
        self.repo = repo
        self.web = "https://github.com/" + repo
        self.revision = "HEAD"

    def _client(self, *, write=False):
        token = os.getenv("GITHUB_WRITE_TOKEN" if write else "GITHUB_TOKEN")
        if write and not token:
            raise RuntimeError("A publication token is required.")
        headers = {"Accept": "application/vnd.github+json"}
        if token:
            headers["Authorization"] = "Bearer " + token
        return httpx.Client(
            base_url=f"https://api.github.com/repos/{self.repo}/",
            headers=headers,
            timeout=12,
            follow_redirects=False,
            trust_env=False,
        )

    def files(self) -> dict[str, str]:
        """Pin the default branch once, then read only regular blobs from its tree."""
        with self._client() as client:
            latest = request_json(client, "commits", params={"per_page": 1})[0]
            revision = _sha(latest["sha"])
            tree = _sha(latest["commit"]["tree"]["sha"])
            listing = request_json(client, f"git/trees/{tree}", params={"recursive": "1"})
            if listing.get("truncated"):
                raise ValueError("GitHub truncated the repository tree. Snapshot refused.")
            blobs = [
                f
                for f in listing["tree"]
                if f["type"] == "blob"
                and f["mode"] in {"100644", "100755"}
                and 0 < f["size"] <= MAX_FILE
                and _eligible(f["path"])
            ]
            if len(blobs) > MAX_FILES or sum(f["size"] for f in blobs) > MAX_SOURCE:
                raise ValueError("Source exceeds the 300-file or 6 MiB snapshot limit.")
            deadline = time.monotonic() + 100

            def read_blob(entry):
                if time.monotonic() > deadline:
                    raise TimeoutError("Index download deadline exceeded.")
                blob = request_json(client, f"git/blobs/{_sha(entry['sha'])}")
                if blob["encoding"] != "base64":
                    raise ValueError("Unsupported blob encoding.")
                data = base64.b64decode("".join(blob["content"].split()), validate=True)
                if len(data) != entry["size"]:
                    raise ValueError("Incomplete GitHub blob.")
                if b"\0" in data:
                    return None
                try:
                    return data.decode("utf-8")
                except UnicodeDecodeError:
                    return None

            with ThreadPoolExecutor(max_workers=4) as pool:
                results = pool.map(read_blob, blobs)
                files = {
                    entry["path"]: source
                    for entry, source in zip(blobs, results, strict=True)
                    if source
                }
            self.revision = revision
            return files

    def issues(self, query: str) -> list[dict]:
        with self._client() as client:
            refs = list(dict.fromkeys(re.findall(r"#([1-9]\d{0,8})\b", query)))[:3]
            if refs:
                rows = [request_json(client, f"issues/{int(number)}") for number in refs]
            else:
                rows = request_json(
                    client,
                    "issues",
                    params={
                        "state": "all",
                        "sort": "updated",
                        "per_page": 50,
                    },
                )
        return _rank(
            query,
            [
                {
                    "kind": "issue",
                    "source": f"GitHub #{issue['number']}",
                    "url": f"{self.web}/issues/{_number(issue['number'])}",
                    "text": f"{issue['title']}\n{issue.get('body') or ''}"[:1800],
                }
                for issue in rows
                if "pull_request" not in issue
            ],
        )

    def commits(self) -> list[dict]:
        evidence = []
        with self._client() as client:
            for row in request_json(client, "commits", params={"per_page": 3}):
                sha = _sha(row["sha"])
                detail = request_json(client, f"commits/{sha}")
                patches = [
                    file["filename"] + "\n" + (file.get("patch") or "")[:800]
                    for file in detail["files"]
                    if _eligible(file["filename"])
                ]
                evidence.append(
                    {
                        "kind": "commit",
                        "source": sha[:8],
                        "url": f"{self.web}/commit/{sha}",
                        "text": "\n".join([row["commit"]["message"][:600], *patches])[:3000],
                    }
                )
        return evidence

    def head(self, number: int) -> str:
        with self._client() as client:
            pull = request_json(client, f"pulls/{_number(number)}")
            if pull["state"] != "open":
                raise RuntimeError("The pull request is no longer open.")
            return _sha(pull["head"]["sha"])

    def pr(self, number: int) -> dict:
        path = f"pulls/{_number(number)}"
        with self._client() as client:
            pull = request_json(client, path)
            sha = _sha(pull["head"]["sha"])
            if pull["changed_files"] > 100:
                raise ValueError("Pull requests over 100 files exceed the review limit.")
            files = request_json(client, f"{path}/files", params={"per_page": 100})
            current = request_json(client, path)
            if len(files) != pull["changed_files"] or current["head"]["sha"] != sha:
                raise RuntimeError("Pull request changed while loading. Retry the investigation.")
        return {
            "number": number,
            "title": pull["title"],
            "head_sha": sha,
            "state": current["state"],
            "url": f"{self.web}/pull/{number}",
            "files": [
                {
                    "path": f["filename"],
                    "additions": f["additions"],
                    "deletions": f["deletions"],
                    "patch": (f.get("patch") or "")[:4000] if _eligible(f["filename"]) else "",
                }
                for f in files
            ],
        }

    def publish(self, number: int, body: str) -> str:
        """Only called by the approval handler with the frozen review text."""
        if not body.strip() or len(body) > 65_536:
            raise ValueError("Empty or oversized review.")
        with self._client(write=True) as client:
            row = request_json(client, f"issues/{_number(number)}/comments", body={"body": body})
        return f"{self.web}/pull/{number}#issuecomment-{int(row['id'])}"


def _atlassian() -> tuple[str, httpx.Client]:
    base = os.getenv("JIRA_BASE_URL", "").rstrip("/")
    email = os.getenv("ATLASSIAN_EMAIL")
    token = os.getenv("ATLASSIAN_API_TOKEN")
    if not re.fullmatch(r"https://[a-z0-9-]+\.atlassian\.net", base) or not email or not token:
        raise ValueError("Configure an Atlassian Cloud tenant, email and API token.")
    return base, httpx.Client(
        base_url=base,
        auth=(email, token),
        timeout=12,
        follow_redirects=False,
        trust_env=False,
    )


def _adf_text(node) -> str:
    """Extract text nodes from Atlassian Document Format, ignoring embeds and URLs."""
    if isinstance(node, str):
        return node
    if not isinstance(node, dict):
        return ""
    if node.get("type") == "text":
        return node.get("text", "")
    return " ".join(_adf_text(child) for child in node.get("content", []))


def jira(query: str) -> list[dict]:
    project = os.getenv("JIRA_PROJECT", "").upper()
    if not project:
        return []
    if not re.fullmatch(r"[A-Z][A-Z0-9_]{1,30}", project):
        raise ValueError("Invalid Jira project key.")
    keys = re.findall(rf"\b{project}-[1-9]\d{{0,8}}\b", query.upper())[:5]
    clause = f" AND key IN ({','.join(keys)})" if keys else ""
    base, client = _atlassian()
    with client:
        data = request_json(
            client,
            "rest/api/3/search/jql",
            params={
                "jql": f'project = "{project}"{clause} ORDER BY updated DESC',
                "fields": "summary,description",
                "maxResults": 40,
            },
        )
    return _rank(
        query,
        [
            {
                "kind": "issue",
                "source": item["key"],
                "url": f"{base}/browse/{item['key']}",
                "text": (
                    item["fields"]["summary"] + "\n" + _adf_text(item["fields"].get("description"))
                )[:1800],
            }
            for item in data["issues"]
            if re.fullmatch(rf"{project}-\d+", item["key"])
        ],
    )


class _PageText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data: str):
        self.parts.append(data)


def docs(query: str) -> list[dict]:
    ids = os.getenv("CONFLUENCE_PAGE_IDS", "").strip()
    if not ids:
        return []
    pages = list(dict.fromkeys(part.strip() for part in ids.split(",")))
    if len(pages) > 10 or not all(re.fullmatch(r"[1-9]\d{0,18}", p) for p in pages):
        raise ValueError("Configure up to ten numeric Confluence page IDs.")
    base, client = _atlassian()
    evidence = []
    with client:
        for page in pages:
            row = request_json(
                client, f"wiki/api/v2/pages/{page}", params={"body-format": "storage"}
            )
            parser = _PageText()
            parser.feed(row["body"]["storage"]["value"])
            parser.close()
            evidence.append(
                {
                    "kind": "docs",
                    "source": row["title"],
                    "url": f"{base}/wiki/pages/viewpage.action?pageId={page}",
                    "text": " ".join([row["title"], *parser.parts])[:3000],
                }
            )
    return _rank(query, evidence)
