"""Workspace access and handling of untrusted input."""

import os
import re
import secrets
from dataclasses import dataclass
from uuid import uuid4

from fastapi import HTTPException, Request, Response

from . import demo

TOOLS = {
    "demo": ("search", "investigate", "history", "audit", "decide"),
    "reader": ("search", "investigate", "history", "audit"),
    "operator": ("search", "investigate", "history", "audit", "index", "decide"),
}


def repository():
    repo = os.environ.get("REVIEWER_REPO", "").strip()
    if not repo:
        return None
    if (
        not re.fullmatch(r"[a-zA-Z0-9-]+/[a-zA-Z0-9_.-]+", repo)
        or repo.split("/")[1] in (".", "..")
        or repo.lower() == demo.REPO
    ):
        raise ValueError("Invalid REVIEWER_REPO. Use owner/name, excluding demo/payments.")
    return repo


def access_keys():
    keys = {role: os.getenv(f"REVIEWER_{role.upper()}_KEY", "") for role in ("reader", "operator")}
    enabled = {role: key for role, key in keys.items() if key}
    if any(
        len(key) < 24 or not key.isascii() or not key.isprintable() or " " in key
        for key in enabled.values()
    ) or len(set(enabled.values())) != len(enabled):
        raise ValueError(
            "Use distinct ReviewerAI keys with at least 24 non-space ASCII characters."
        )
    return enabled


@dataclass(frozen=True)
class Principal:
    role: str
    session: str
    repo: str | None

    @property
    def scopes(self):
        demo_scope = "demo:" + self.session
        return demo_scope, "live:" + self.repo if self.repo else demo_scope

    def scope(self, sample):
        return self.scopes[0 if sample else 1]

    def require(self, db, tool, sample):
        if (not sample and not self.repo) or tool not in TOOLS["demo" if sample else self.role]:
            db.audit(self.scope(sample), self.role, tool, "denied")
            raise HTTPException(403, "This tool needs an authorized key and configured repository.")


def identify(request: Request, response: Response) -> Principal:
    session = request.cookies.get("reviewer_demo", "")
    if not re.fullmatch(r"[a-f0-9]{32}", session):
        session = uuid4().hex
        response.set_cookie(
            "reviewer_demo",
            session,
            httponly=True,
            samesite="strict",
            secure=request.url.scheme == "https",
            path="/api/v2",
        )
    header = request.headers.get("Authorization")
    if header is None:
        return Principal("demo", session, None)
    for role, key in request.app.state.keys.items():
        if secrets.compare_digest(header.encode(), ("Bearer " + key).encode()):
            return Principal(role, session, request.app.state.repo)
    request.app.state.db.audit("demo:" + session, "unknown", "authenticate", "denied")
    raise HTTPException(401, "Invalid ReviewerAI access key.")


# Best effort only. Administrators must still select suitable repositories and logs.
_SECRET = re.compile(
    r"(?i)\b(?:bearer|basic)\s+\S+|(?:github_pat_|gh[pousr]_|sk-|AIza)[A-Za-z0-9_-]{15,}"
    r"|(?:password|api[_-]?key|access[_-]?token|secret|authorization|cookie|token)"
    r"""["']?\s*[:=]\s*["']?(?:(?:Bearer|Basic)\s+)?[^\s,'";}]+"""
    r"|-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----"
)


def redact(value):
    if isinstance(value, str):
        return _SECRET.sub("[redacted]", value.replace("\x00", ""))
    if isinstance(value, list):
        return [redact(item) for item in value]
    if isinstance(value, dict):
        return {key: redact(item) for key, item in value.items()}
    return value
