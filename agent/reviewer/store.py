"""Durable proposals and audit metadata. SQL state transitions serialize approvals."""

import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import UTC, datetime

import psycopg


def now() -> str:
    return datetime.now(UTC).isoformat(timespec="microseconds")


class Store:
    def __init__(self):
        self.dsn = os.getenv("DATABASE_URL")
        self.path = os.getenv("REVIEWER_DB", "reviewer.sqlite3")
        with self.connection() as execute:
            execute("""CREATE TABLE IF NOT EXISTS review_runs (
                id TEXT PRIMARY KEY, scope TEXT NOT NULL, created_at TEXT NOT NULL,
                repo TEXT NOT NULL, question TEXT NOT NULL, payload TEXT NOT NULL,
                status TEXT NOT NULL, comment_url TEXT)""")
            execute("""CREATE TABLE IF NOT EXISTS review_events (
                scope TEXT NOT NULL, event_time TEXT NOT NULL, actor TEXT NOT NULL,
                tool TEXT NOT NULL, outcome TEXT NOT NULL, detail TEXT NOT NULL)""")
            execute("CREATE INDEX IF NOT EXISTS runs_by_scope ON review_runs(scope, created_at)")
            execute("CREATE INDEX IF NOT EXISTS audit_by_scope ON review_events(scope, event_time)")

    @contextmanager
    def connection(self):
        if self.dsn:
            with psycopg.connect(self.dsn, connect_timeout=5) as conn:
                yield lambda sql, params=(): conn.execute(sql.replace("?", "%s"), params)
        else:
            conn = sqlite3.connect(self.path, timeout=10)
            try:
                with conn:
                    yield conn.execute
            finally:
                conn.close()

    def audit(self, scope, actor, tool, outcome, detail=""):
        with self.connection() as execute:
            execute(
                "INSERT INTO review_events VALUES (?, ?, ?, ?, ?, ?)",
                (scope, now(), actor, tool, outcome, detail),
            )

    def events(self, scopes):
        with self.connection() as execute:
            rows = execute(
                """SELECT event_time, actor, tool, outcome, detail FROM review_events
                WHERE scope IN (?, ?) ORDER BY event_time DESC LIMIT 100""",
                scopes,
            ).fetchall()
        return [dict(zip(("time", "actor", "tool", "outcome", "detail"), row)) for row in rows]

    def save(self, scope, run):
        with self.connection() as execute:
            execute(
                "INSERT INTO review_runs VALUES (?, ?, ?, ?, ?, ?, ?, NULL)",
                (
                    run["id"],
                    scope,
                    run["created_at"],
                    run["repo"],
                    run["question"],
                    json.dumps(run, allow_nan=False),
                    run["status"],
                ),
            )

    def runs(self, scopes):
        with self.connection() as execute:
            rows = execute(
                """SELECT id, repo, created_at, question, status, scope FROM review_runs
                WHERE scope IN (?, ?) ORDER BY created_at DESC LIMIT 50""",
                scopes,
            ).fetchall()
        return [
            {
                "id": rid,
                "repo": repo,
                "created_at": created,
                "question": question,
                "status": status,
                "demo": scope.startswith("demo:"),
            }
            for rid, repo, created, question, status, scope in rows
        ]

    def get(self, scopes, rid):
        with self.connection() as execute:
            row = execute(
                """SELECT payload, status, comment_url FROM review_runs
                WHERE scope IN (?, ?) AND id = ?""",
                (*scopes, rid),
            ).fetchone()
        if row:
            return {**json.loads(row[0]), "status": row[1], "comment_url": row[2]}
        return None

    def transition(self, scope, rid, expected, status, actor, url=None):
        """Claim and audit in the same transaction, before any network side effect."""
        with self.connection() as execute:
            result = execute(
                """UPDATE review_runs SET status = ?, comment_url = ?
                WHERE scope = ? AND id = ? AND status = ?""",
                (status, url, scope, rid, expected),
            )
            if result.rowcount != 1:
                return False
            execute(
                "INSERT INTO review_events VALUES (?, ?, ?, ?, ?, ?)",
                (scope, now(), actor, "decide", status, rid),
            )
            return True
