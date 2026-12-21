"""FastAPI entry point for the web app and the MCP adapter."""

import os
from contextlib import asynccontextmanager
from pathlib import Path
from threading import BoundedSemaphore
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from . import __version__, connectors, demo
from .investigations import Investigation, decide, integrations, investigate
from .policy import TOOLS, Principal, access_keys, identify, redact, repository
from .retrieval import Index
from .store import Store


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.keys = access_keys()
    app.state.repo = repository()
    app.state.db = Store()
    app.state.index = Index()
    app.state.index.replace(demo.REPO, demo.FILES)
    app.state.indexing = BoundedSemaphore(1)
    app.state.capacity = BoundedSemaphore(4)
    yield


app = FastAPI(title="ReviewerAI", version=__version__, lifespan=lifespan)
router = APIRouter(prefix="/api/v2")
User = Annotated[Principal, Depends(identify)]


class Search(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    demo: bool = True
    query: str = Field(min_length=2, max_length=500)
    limit: int = Field(default=8, ge=1, le=20)


class Decision(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal["approve", "reject"]


@app.middleware("http")
async def headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Frame-Options"] = "DENY"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    # Do not echo the input (including potentially sensitive logs).
    return JSONResponse(
        status_code=422,
        content={
            "detail": [
                {"loc": err["loc"], "msg": err["msg"], "type": err["type"]} for err in exc.errors()
            ]
        },
    )


@app.get("/healthz")
def health():
    return {"status": "ok", "version": __version__}


@router.get("/status")
def status(user: User):
    return {
        "repo": user.repo,
        "role": user.role,
        "tools": TOOLS[user.role],
        "indexed": bool(user.repo and app.state.index.indexed(user.repo)),
        "integrations": integrations() if user.repo else [],
    }


@router.post("/index")
def build_index(user: User):
    state = app.state
    user.require(state.db, "index", False)
    if not state.indexing.acquire(blocking=False):
        raise HTTPException(409, "An index is already being built.")
    try:
        github = connectors.GitHub(user.repo)
        files = github.files()
        result = state.index.replace(user.repo, redact(files), revision=github.revision)
    except Exception as err:
        state.db.audit(user.scope(False), user.role, "index", "failed")
        raise HTTPException(
            502, "Index failed. Check GitHub access, repository limits and embedding service."
        ) from err
    finally:
        state.indexing.release()
    state.db.audit(user.scope(False), user.role, "index", "ok", f"{result['chunks']} chunks")
    return result


@router.post("/search")
def search(user: User, data: Search):
    state = app.state
    user.require(state.db, "search", data.demo)
    repo = demo.REPO if data.demo else user.repo
    if not state.index.indexed(repo):
        state.db.audit(user.scope(data.demo), user.role, "search", "unindexed")
        raise HTTPException(409, "Ask an operator to build the repository index first.")
    try:
        results = state.index.search(repo, redact(data.query), data.limit)
    except Exception as err:
        state.db.audit(user.scope(data.demo), user.role, "search", "failed")
        raise HTTPException(502, "Search failed. Check the index and embedding provider.") from err
    state.db.audit(user.scope(data.demo), user.role, "search", "ok")
    return {"results": results}


@router.post("/investigate")
def run_investigation(user: User, data: Investigation):
    if not app.state.capacity.acquire(blocking=False):
        raise HTTPException(429, "All investigators are busy. Try again shortly.")
    try:
        return investigate(app.state, user, data)
    finally:
        app.state.capacity.release()


@router.get("/runs")
def history(user: User):
    return {"runs": app.state.db.runs(user.scopes)}


@router.get("/runs/{rid}")
def get_run(user: User, rid: UUID):
    run = app.state.db.get(user.scopes, str(rid))
    if not run:
        raise HTTPException(404, "No investigation found.")
    return run


@router.post("/runs/{rid}/decision")
def submit_decision(user: User, rid: UUID, data: Decision):
    return decide(app.state.db, user, get_run(user, rid), data.action)


@router.get("/audit")
def audit(user: User):
    return {"events": app.state.db.events(user.scopes)}


app.include_router(router)

if os.getenv("REVIEWER_STATIC"):
    dist = Path(os.environ["REVIEWER_STATIC"]).resolve()
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/", include_in_schema=False)
    @app.get("/agent", include_in_schema=False)
    def ui():
        return FileResponse(dist / "index.html")

    @app.get("/favicon.svg", include_in_schema=False)
    def favicon():
        return FileResponse(dist / "favicon.svg")
