from concurrent.futures import ThreadPoolExecutor
from typing import ClassVar

import pytest
from fastapi.testclient import TestClient

from reviewer import connectors, demo
from reviewer.api import app
from reviewer.policy import access_keys, redact, repository

BASE = "/api/v2"
KEYS = {"reader": "r" * 32, "operator": "o" * 32}
AUTH = {name: {"Authorization": f"Bearer {key}"} for name, key in KEYS.items()}
QUESTION = "Investigate why payments failed after deployment. Suggest a fix and tests."


@pytest.fixture
def api(tmp_path, monkeypatch):
    for key in ("DATABASE_URL", "GEMINI_API_KEY", "GITHUB_TOKEN", "OLLAMA_URL", "JIRA_BASE_URL"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv("REVIEWER_DB", str(tmp_path / "test.sqlite3"))
    monkeypatch.setenv("REVIEWER_REPO", "team/repo")
    monkeypatch.setenv("GITHUB_WRITE_TOKEN", "mock-publisher")
    for role, key in KEYS.items():
        monkeypatch.setenv(f"REVIEWER_{role.upper()}_KEY", key)

    class GitHub:
        comments: ClassVar[list] = []
        head_sha = demo.PR["head_sha"]
        revision = "a" * 40

        def __init__(self, repo):
            assert repo == "team/repo"

        def files(self):
            return {**demo.FILES, "config.py": "password=superprivate"}

        def pr(self, number):
            return {**demo.PR, "number": number}

        def issues(self, query):
            return demo.EVIDENCE[:1]

        def commits(self):
            return demo.EVIDENCE[1:2]

        def head(self, number):
            return self.head_sha

        def publish(self, number, body):
            self.comments.append((number, body))
            return f"https://github.com/team/repo/pull/{number}#issuecomment-4"

    monkeypatch.setattr(connectors, "GitHub", GitHub)
    with TestClient(app) as client:
        yield client


def test_demo_evidence_approval_history_and_isolation(api):
    assert api.get("/healthz").json()["version"] == "2.0.0"
    assert api.get(BASE + "/status").json()["repo"] is None
    search = api.post(BASE + "/search", json={"query": "billing latency"})
    assert any("gateway" in e["source"] for e in search.json()["results"])
    response = api.post(BASE + "/investigate", json={"question": QUESTION})
    assert response.status_code == 200
    run = response.json()
    assert run["status"] == "pending"
    assert run["report"]["risk"]["level"] == "high"
    assert "1200" in run["report"]["summary"]
    assert len(run["report"]["tests"]) >= 3
    assert {e["kind"] for e in run["evidence"]} >= {"issue", "log", "code", "pr", "commit"}
    assert run["report"]["usage"]["cost_usd"] == 0
    assert api.get(BASE + "/runs").json()["runs"][0]["id"] == run["id"]
    url = BASE + "/runs/" + run["id"]
    assert api.post(url + "/decision", json={"action": "approve"}).json()["status"] == "simulated"
    assert api.post(url + "/decision", json={"action": "approve"}).status_code == 409
    assert not connectors.GitHub.comments
    api.cookies.clear()
    assert api.get(url).status_code == 404
    assert not api.get(BASE + "/runs").json()["runs"]


def test_scope_and_validation(api):
    assert api.post(BASE + "/index").status_code == 403
    assert api.post(BASE + "/index", headers=AUTH["reader"]).status_code == 403
    assert api.get(BASE + "/status", headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert (
        api.post(BASE + "/investigate", json={"demo": False, "question": QUESTION}).status_code
        == 403
    )
    assert (
        api.post(
            BASE + "/search", headers=AUTH["reader"], json={"demo": False, "query": "checkout"}
        ).status_code
        == 409
    )
    for data in ({"repo": "other/repo"}, {"logs": "x" * 12001}, {"pr_number": -1}):
        assert (
            api.post(BASE + "/investigate", json={"question": QUESTION, **data}).status_code == 422
        )
    assert api.post(BASE + "/index", headers=AUTH["operator"]).json()["files"] >= 4
    status = api.get(BASE + "/status", headers=AUTH["reader"]).json()
    assert status["indexed"] and status["repo"] == "team/repo"
    assert "decide" not in status["tools"]
    assert (
        "superprivate"
        not in api.post(
            BASE + "/search", headers=AUTH["reader"], json={"demo": False, "query": "config"}
        ).text
    )


def proposal(api):
    response = api.post(
        BASE + "/investigate",
        headers=AUTH["reader"],
        json={"demo": False, "question": QUESTION, "pr_number": 27, "logs": "token=hidden-value"},
    )
    assert response.status_code == 200
    assert "hidden-value" not in response.text
    run = response.json()
    return BASE + "/runs/" + run["id"], run


def test_publishes_only_the_approved_body_once(api):
    url, run = proposal(api)
    assert api.get(url).status_code == 404
    assert api.get(url, headers=AUTH["operator"]).json() == run
    decision = url + "/decision"
    body = {"action": "approve"}
    assert api.post(decision, headers=AUTH["reader"], json=body).status_code == 403
    assert (
        api.post(decision, headers=AUTH["operator"], json={**body, "review": "other"}).status_code
        == 422
    )
    assert not connectors.GitHub.comments
    with ThreadPoolExecutor(max_workers=3) as pool:
        responses = list(
            pool.map(lambda _: api.post(decision, headers=AUTH["operator"], json=body), range(3))
        )
    assert sorted(response.status_code for response in responses) == [200, 409, 409]
    assert connectors.GitHub.comments == [(27, run["report"]["review"])]
    assert api.get(url, headers=AUTH["reader"]).json()["status"] == "published"
    audit = api.get(BASE + "/audit", headers=AUTH["operator"])
    assert "published" in audit.text and "denied" in audit.text and QUESTION not in audit.text
    assert "published" not in api.get(BASE + "/audit").text


def test_rejection_and_stale_heads(api):
    url, _ = proposal(api)

    def act(url, action):
        return api.post(url + "/decision", headers=AUTH["operator"], json={"action": action})

    assert act(url, "reject").json()["status"] == "rejected"
    assert act(url, "approve").status_code == 409
    url, _ = proposal(api)
    connectors.GitHub.head_sha = "c" * 40
    assert act(url, "approve").status_code == 409
    assert api.get(url, headers=AUTH["operator"]).json()["status"] == "failed"
    assert not connectors.GitHub.comments


def test_partial_failure_and_absent_write_token(api, monkeypatch):
    monkeypatch.delenv("GITHUB_WRITE_TOKEN")

    def fail(*args):
        raise RuntimeError("private exception")

    monkeypatch.setattr(connectors.GitHub, "commits", fail)
    url, run = proposal(api)
    assert run["status"] == "read_only" and "github.commits" in str(run["warnings"])
    assert "private exception" not in str(run)
    assert (
        api.post(
            url + "/decision", headers=AUTH["operator"], json={"action": "approve"}
        ).status_code
        == 409
    )


def test_config_validation_and_redaction(monkeypatch):
    monkeypatch.setenv("REVIEWER_REPO", "a/..")
    with pytest.raises(ValueError):
        repository()
    monkeypatch.setenv("REVIEWER_READER_KEY", "x" * 24)
    monkeypatch.setenv("REVIEWER_OPERATOR_KEY", "x" * 24)
    with pytest.raises(ValueError):
        access_keys()
    assert "private" not in redact('{"api_key":"private"} Authorization: Bearer private')
