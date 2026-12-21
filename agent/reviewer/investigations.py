"""Collect independent, bounded evidence before invoking the read-only graph."""

import os
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field

from . import connectors, demo, workflow
from .policy import Principal, redact
from .store import now


class Investigation(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    demo: bool = True
    question: str = Field(min_length=3, max_length=1000)
    logs: str = Field(default="", max_length=12000)
    pr_number: int | None = Field(default=None, ge=1, le=2147483647)


def integrations():
    enabled = ["GitHub"]
    if (
        os.getenv("JIRA_BASE_URL")
        and os.getenv("ATLASSIAN_EMAIL")
        and os.getenv("ATLASSIAN_API_TOKEN")
    ):
        if os.getenv("JIRA_PROJECT"):
            enabled.append("Jira")
        if os.getenv("CONFLUENCE_PAGE_IDS"):
            enabled.append("Confluence")
    if os.getenv("OLLAMA_URL"):
        enabled.append("Ollama")
    if os.getenv("GEMINI_API_KEY"):
        enabled.append("Gemini")
    return enabled


def investigate(state, user: Principal, data: Investigation):
    user.require(state.db, "investigate", data.demo)
    scope = user.scope(data.demo)
    repo = demo.REPO if data.demo else user.repo
    question = redact(data.question)
    rid = str(uuid4())
    evidence, warnings = [], []
    pr = None

    def log(tool, outcome):
        state.db.audit(scope, user.role, tool, outcome, rid)

    if data.demo:
        if data.pr_number not in (None, 42):
            raise HTTPException(422, "The payment demo contains only PR #42.")
        pr = demo.PR
        evidence.extend(demo.EVIDENCE)
        log("fixtures", "ok")

    calls = {"search": lambda: state.index.search(repo, question)}
    if not data.demo:
        github = connectors.GitHub(repo)
        if data.pr_number:
            calls["github.pr"] = lambda: github.pr(data.pr_number)
        calls["github.issues"] = lambda: github.issues(question)
        calls["github.commits"] = github.commits
        enabled = integrations()
        if "Jira" in enabled:
            calls["jira"] = lambda: connectors.jira(question)
        if "Confluence" in enabled:
            calls["confluence"] = lambda: connectors.docs(question)
        if not state.index.indexed(repo):
            warnings.append(
                "Repository code has not been indexed. Ask an operator to build the index."
            )

    with ThreadPoolExecutor(max_workers=5) as pool:
        jobs = {name: pool.submit(fn) for name, fn in calls.items()}
        for name, job in jobs.items():
            try:
                result = job.result()
            except Exception:  # noqa: BLE001 - one failed integration must not discard other evidence
                log(name, "failed")
                warnings.append(
                    f"{name} unavailable. Check configuration, permissions and service limits."
                )
                continue
            log(name, "ok")
            if name == "github.pr":
                pr = result
            else:
                evidence.extend(result)

    if data.logs:
        evidence.insert(0, {"kind": "log", "source": "Submitted logs", "text": data.logs})
    if pr:
        evidence.insert(
            0,
            {
                "kind": "pr",
                "source": f"PR #{pr['number']}",
                "url": pr["url"],
                "text": pr["title"]
                + "\n"
                + "\n".join(f"{file['path']}\n{file['patch']}" for file in pr["files"])[:4000],
            },
        )
    if not evidence:
        log("investigate", "failed")
        raise HTTPException(422, "No evidence available. Index the repo, check access or add logs.")

    pr, evidence = redact(pr), redact(evidence)
    try:
        report = workflow.investigate(question, evidence, pr, demo=data.demo)
    except Exception as err:
        log("workflow", "failed")
        raise HTTPException(502, "The analysis could not finish. No proposal was made.") from err
    log("workflow", "ok")
    publishable = (
        pr
        and pr.get("head_sha")
        and pr.get("state", "open") == "open"
        and (data.demo or os.getenv("GITHUB_WRITE_TOKEN"))
    )
    run = {
        "id": rid,
        "repo": repo,
        "demo": data.demo,
        "created_at": now(),
        "question": question,
        "evidence": evidence,
        "pr": pr,
        "warnings": warnings,
        "report": report,
        "status": "pending" if publishable else "read_only",
        "comment_url": None,
    }
    state.db.save(scope, run)
    log("investigate", "ok")
    return run


def decide(db, user: Principal, run, action):
    sample, rid = run["demo"], run["id"]
    user.require(db, "decide", sample)
    scope = user.scope(sample)
    target = "rejected" if action == "reject" else "simulated" if sample else "publishing"
    if not db.transition(scope, rid, "pending", target, user.role):
        db.audit(scope, user.role, "decide", "conflict", rid)
        raise HTTPException(409, "Only pending proposals can be decided once.")
    if target == "publishing":
        # Never retry after an ambiguous network failure. A second write might duplicate the first.
        try:
            client = connectors.GitHub(user.repo)
            number = run["pr"]["number"]
            if run["repo"] != user.repo or client.head(number) != run["pr"]["head_sha"]:
                raise HTTPException(409, "The PR has changed. Run a fresh investigation.")
            url = client.publish(number, run["report"]["review"])
        except Exception as err:
            db.transition(scope, rid, "publishing", "failed", user.role)
            if isinstance(err, HTTPException):
                raise
            raise HTTPException(
                502, "Publication unconfirmed. Check the PR before trying again."
            ) from err
        db.transition(scope, rid, "publishing", "published", user.role, url)
    return db.get(user.scopes, rid)
