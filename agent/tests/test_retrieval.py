"""Repository snapshot, retrieval and external integration contract tests."""

import base64
import json
import os
from uuid import uuid4

import httpx
import psycopg
import pytest

from reviewer import connectors, demo, retrieval
from reviewer.connectors import GitHub
from reviewer.retrieval import Index

REPO = "acme/checkout"
SHA = "a" * 40


@pytest.fixture(autouse=True)
def isolated(monkeypatch):
    for name in (
        "GITHUB_TOKEN",
        "GITHUB_WRITE_TOKEN",
        "DATABASE_URL",
        "OLLAMA_URL",
        "JIRA_BASE_URL",
        "JIRA_PROJECT",
        "CONFLUENCE_PAGE_IDS",
        "ATLASSIAN_EMAIL",
        "ATLASSIAN_API_TOKEN",
    ):
        monkeypatch.delenv(name, raising=False)


@pytest.fixture
def mock_http(monkeypatch):
    original = httpx.Client

    def activate(handler):
        transport = httpx.MockTransport(handler)
        monkeypatch.setattr(httpx, "Client", lambda **kw: original(transport=transport, **kw))

    return activate


def test_offline_search_is_scoped_and_supports_synonyms():
    index = Index()
    assert not index.indexed(REPO)
    index.replace(
        REPO,
        {
            "src/card.ts": "async function charge() { return gateway.submit(); }",
            "docs/auth.md": "Users may login using an OAuth app.",
        },
        revision=SHA,
    )
    index.replace("org/other", {"other.py": "payment processing"})
    result = index.search(REPO, "payments", limit=1)
    assert len(result) == 1
    assert result[0]["source"] == "src/card.ts"
    assert result[0]["url"] == f"https://github.com/{REPO}/blob/{SHA}/src/card.ts#L1"
    assert index.search(REPO, "authentication")[0]["kind"] == "docs"
    assert index.search("org/unknown", "payment") == []
    assert index.search(REPO, " ") == []
    assert index.indexed(REPO)


def test_chunk_line_numbers_and_snapshot_replacement(monkeypatch):
    index = Index()
    source = "x\n" * 55 + "charge(payment)\n"
    info = index.replace(REPO, {"gateway.py": source, "empty": "", "binary": "\0"})
    assert info == {"provider": "local-feature-hash", "files": 1, "chunks": 2}
    match = index.search(REPO, "payment")[0]
    assert match["start_line"] == 44
    assert match["text"] == "\n".join(source.splitlines()[43:])
    with pytest.raises(ValueError):
        index.replace(REPO, {})
    monkeypatch.setattr(retrieval, "MAX_CHUNKS", 1)
    with pytest.raises(ValueError):
        index.replace(REPO, {"generated.ts": "x" * 2000})
    assert index.search(REPO, "payment")[0] == match
    index.replace(REPO, {"new.py": "charge()"})
    assert [r["source"] for r in index.search(REPO, "payment")] == ["new.py"]


def test_neural_batching_invalid_vectors_and_demo_is_offline(monkeypatch, mock_http):
    calls = []

    def handler(request):
        assert str(request.url) == "http://ollama:11434/api/embed"
        data = json.loads(request.content)
        assert data["model"] == "all-minilm"
        size = len(data["input"])
        calls.append(size)
        return httpx.Response(200, json={"embeddings": [[1.0] * 384] * size})

    mock_http(handler)
    monkeypatch.setenv("OLLAMA_URL", "http://ollama:11434/")
    index = Index()
    assert index.replace(demo.REPO, demo.FILES)["provider"] == "local-feature-hash"
    assert index.search(demo.REPO, "payment outage")
    assert not calls
    files = {f"{i}.py": "print('hello')" for i in range(33)}
    assert index.replace(REPO, files)["provider"] == "ollama/all-minilm"
    assert index.search(REPO, "hello")[0]["score"] == 1
    assert calls == [32, 1, 1]
    mock_http(lambda _: httpx.Response(200, json={"embeddings": [[1]]}))
    with pytest.raises(ValueError, match="384"):
        index.replace(REPO, {"bad.py": "bad"})
    assert index.indexed(REPO)


@pytest.mark.skipif(
    not os.getenv("TEST_DATABASE_URL"), reason="Provide a disposable pgvector database"
)
def test_pgvector_roundtrip(monkeypatch):
    dsn = os.environ["TEST_DATABASE_URL"]
    monkeypatch.setenv("DATABASE_URL", dsn)
    scope = f"tests/{uuid4()}"
    index = Index()
    try:
        index.replace(scope, {"file.py": "charge()"})
        assert Index().search(scope, "checkout")[0]["source"] == "file.py"
        index.replace(scope, {"other.py": "charge()"})
        assert [r["source"] for r in index.search(scope, "checkout")] == ["other.py"]
    finally:
        with psycopg.connect(dsn) as db:
            db.execute("DELETE FROM reviewer_chunks WHERE repo=%s", (scope,))


@pytest.mark.parametrize(
    "repo", ["owner/..", "../repo", "owner/repo?token=unsafe", "a/b/c", "user@other"]
)
def test_reject_repository_path_injection(repo):
    with pytest.raises(ValueError):
        GitHub(repo)


def test_github_reads_pinned_regular_source_only(monkeypatch, mock_http):
    monkeypatch.setenv("GITHUB_TOKEN", "read")
    source = b"def submit(): pass"
    blob = {"type": "blob", "mode": "100644", "size": len(source), "sha": "b" * 40}
    listing = [
        dict(blob, path="src/core.py"),
        dict(blob, path="link.py", mode="120000"),
        dict(blob, path=".env.local"),
        dict(blob, path="nested/credentials.json"),
        dict(blob, path="vendor/index.js"),
        dict(blob, path="huge.py", size=300_000),
    ]
    paths = []

    def handler(request):
        assert request.headers["authorization"] == "Bearer read"
        assert request.method == "GET" and request.url.host == "api.github.com"
        path = request.url.path.removeprefix(f"/repos/{REPO}/")
        paths.append(path)
        if path == "commits":
            return httpx.Response(200, json=[{"sha": SHA, "commit": {"tree": {"sha": SHA}}}])
        if path == "git/trees/" + SHA:
            assert request.url.params["recursive"] == "1"
            return httpx.Response(200, json={"tree": listing})
        assert path == "git/blobs/" + "b" * 40
        return httpx.Response(
            200,
            json={"encoding": "base64", "content": base64.b64encode(source).decode()},
        )

    mock_http(handler)
    gh = GitHub(REPO)
    assert gh.files() == {"src/core.py": source.decode()}
    assert gh.revision == SHA
    assert len(paths) == 3
    monkeypatch.setattr(connectors, "MAX_FILES", 0)
    with pytest.raises(ValueError):
        gh.files()


def test_github_evidence_and_separate_write_credential(monkeypatch, mock_http):
    writes = []
    monkeypatch.setenv("GITHUB_TOKEN", "read")

    def handler(request):
        path = request.url.path.removeprefix(f"/repos/{REPO}/")
        if request.method == "POST":
            assert path == "issues/5/comments"
            assert request.headers["authorization"] == "Bearer write"
            writes.append(json.loads(request.content))
            return httpx.Response(201, json={"id": 123})
        assert request.headers["authorization"] == "Bearer read"
        payloads = {
            "issues": [
                {"number": 1, "title": "Unrelated"},
                {"number": 7, "title": "Timeout"},
            ],
            "issues/7": {"number": 7, "title": "Timeout", "body": "error"},
            "commits": [{"sha": SHA, "commit": {"message": "fix"}}],
            "commits/" + SHA: {"files": [{"filename": "a.js", "patch": "+ add()"}]},
            "pulls/5": {
                "title": "Fix",
                "head": {"sha": SHA},
                "state": "open",
                "changed_files": 1,
            },
            "pulls/5/files": [
                {"filename": "a.js", "patch": "+ add()", "additions": 1, "deletions": 0}
            ],
        }
        return httpx.Response(200, json=payloads[path])

    mock_http(handler)
    gh = GitHub(REPO)
    assert gh.issues("Timeout")[0]["source"] == "GitHub #7"
    assert gh.issues("see #7")[0]["text"] == "Timeout\nerror"
    assert "+ add()" in gh.commits()[0]["text"]
    assert gh.pr(5)["files"][0]["patch"] == "+ add()"
    assert gh.head(5) == SHA
    with pytest.raises(RuntimeError):
        gh.publish(5, "review")
    assert writes == []
    monkeypatch.setenv("GITHUB_WRITE_TOKEN", "write")
    assert gh.publish(5, "review").endswith("/pull/5#issuecomment-123")
    assert writes == [{"body": "review"}]


def test_github_refuses_partial_or_changed_pull_and_closed_head(mock_http):
    states = iter(
        [
            {"changed_files": 1, "head": {"sha": SHA}},
            [{"filename": "a.js"}],
            {"head": {"sha": "b" * 40}},
            {"state": "closed"},
        ]
    )
    mock_http(lambda _: httpx.Response(200, json=next(states)))
    gh = GitHub(REPO)
    with pytest.raises(RuntimeError, match="changed"):
        gh.pr(42)
    with pytest.raises(RuntimeError, match="open"):
        gh.head(42)


def test_connectors_fail_closed_on_redirect_and_oversize(monkeypatch, mock_http):
    mock_http(lambda _: httpx.Response(302, headers={"Location": "https://example.com/private"}))
    with pytest.raises(RuntimeError, match="302"):
        GitHub(REPO).head(1)
    monkeypatch.setattr(connectors, "MAX_RESPONSE", 5)
    mock_http(lambda _: httpx.Response(200, json={"private": "never surface"}))
    with pytest.raises(RuntimeError, match="exceeded") as error:
        GitHub(REPO).head(1)
    assert "private" not in str(error.value)


def test_atlassian_scope_and_content_extraction(monkeypatch, mock_http):
    assert not connectors.jira("checkout") and not connectors.docs("checkout")
    monkeypatch.setenv("ATLASSIAN_EMAIL", "reader@example.com")
    monkeypatch.setenv("ATLASSIAN_API_TOKEN", "token")
    monkeypatch.setenv("JIRA_BASE_URL", "https://tenant.atlassian.net")
    monkeypatch.setenv("JIRA_PROJECT", "PAY")
    monkeypatch.setenv("CONFLUENCE_PAGE_IDS", "12")

    def handler(request):
        assert request.url.host == "tenant.atlassian.net"
        assert request.headers["authorization"].startswith("Basic ")
        if request.url.path == "/rest/api/3/search/jql":
            assert (
                request.url.params["jql"]
                == 'project = "PAY" AND key IN (PAY-1) ORDER BY updated DESC'
            )
            description = {"type": "doc", "content": [{"type": "text", "text": "504"}]}
            return httpx.Response(
                200,
                json={
                    "issues": [
                        {
                            "key": "PAY-1",
                            "fields": {
                                "summary": "Checkout",
                                "description": description,
                            },
                        },
                        {"key": "OTHER-1", "fields": {"summary": "Ignore"}},
                    ]
                },
            )
        assert request.url.path == "/wiki/api/v2/pages/12"
        return httpx.Response(
            200,
            json={
                "title": "Guide",
                "body": {"storage": {"value": "<p>Checkout policy</p>"}},
            },
        )

    mock_http(handler)
    rows = connectors.jira("Check PAY-1 OR project = OTHER")
    assert len(rows) == 1 and rows[0]["text"] == "Checkout\n504"
    assert connectors.docs("checkout")[0]["text"] == "Guide Checkout policy"
    monkeypatch.setenv("JIRA_BASE_URL", "https://tenant.atlassian.net.example.com")
    with pytest.raises(ValueError):
        connectors.jira("PAY-1")
