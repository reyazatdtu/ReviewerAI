"""End-to-end check with the MCP SDK's stdio transport and a real loopback API."""

import asyncio
import json
import socket
import sys
import threading
import time

import uvicorn
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

from reviewer.api import app


async def exercise(port):
    params = StdioServerParameters(
        command=sys.executable,
        args=["-m", "reviewer.mcp_server"],
        env={"REVIEWER_API_URL": f"http://127.0.0.1:{port}/api/v2"},
    )
    async with (
        stdio_client(params) as (reader, writer),
        ClientSession(reader, writer) as session,
    ):
        await session.initialize()
        tools = (await session.list_tools()).tools
        assert {tool.name for tool in tools} == {
            "workspace_status",
            "search_repository",
            "get_investigation",
            "investigate_incident",
            "review_pull_request",
        }

        async def call(name, **args):
            result = await session.call_tool(name, arguments=args)
            assert not result.isError, result.content
            return result.structuredContent or json.loads(result.content[0].text)

        assert (await call("workspace_status"))["repo"] is None
        assert (await call("search_repository", query="payment gateway"))["results"]
        run = await call("review_pull_request", pr_number=42)
        assert run["report"]["risk"]["level"] == "high"
        saved = await call("get_investigation", run_id=run["id"])
        assert saved["status"] == "pending"
        assert saved["report"]["review"] == run["report"]["review"]


def test_stdio(tmp_path, monkeypatch):
    for key in ("DATABASE_URL", "REVIEWER_REPO", "REVIEWER_OPERATOR_KEY", "REVIEWER_READER_KEY"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv("REVIEWER_DB", str(tmp_path / "stdio.sqlite3"))
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        server = uvicorn.Server(uvicorn.Config(app, log_level="error", ws="none"))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            deadline = time.monotonic() + 15
            while not server.started:
                assert thread.is_alive() and time.monotonic() < deadline
                time.sleep(0.05)
            asyncio.run(asyncio.wait_for(exercise(sock.getsockname()[1]), timeout=90))
        finally:
            server.should_exit = True
            thread.join(timeout=5)
