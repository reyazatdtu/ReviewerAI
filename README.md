# ReviewerAI 2.0

Investigate a deployment failure, assess pull request risk and draft a review with regression tests. ReviewerAI connects repository search, GitHub, Jira and documentation through a FastAPI service, a React and TypeScript workspace, and a custom MCP server.

The original GitHub OAuth dashboard and Express review service are still available. The 2.0 workspace can run independently.

## Run the payment incident

From the repository root with Docker Compose installed, run the following command.

```sh
docker compose up --build -d --wait
```

Open [the workspace](http://127.0.0.1:8000) and select **Run investigation**. No keys or external model downloads are needed for the sample incident.

> Investigate why the latest deployment caused payment failures. Identify the relevant code changes and suggest a fix with test cases.

1. **Findings** links PR #42 to a gateway timeout change from 5,000 ms to 500 ms. The provider's p95 latency was 1,200 ms and HTTP 504s rose from 0.1% to 8.4%.
2. **Evidence** shows the synthetic issue, commit, logs and retrieved code. **Files** shows the patch. **Test cases** covers slow responses, timeouts and duplicate charges.
3. **Evaluation** shows how the five agents reached the result and which automated checks passed. **Review draft** shows the exact comment. Simulate approval and inspect **History** and **Audit log**.
4. Try **Code search** with `billing latency` to find related source and documentation.

Run `docker compose down` to stop. The database persists in a named volume. For a development setup without Docker, see [Local development](#local-development).

## How an investigation works

```mermaid
flowchart LR
  Web[TypeScript workspace] --> API[FastAPI]
  Client[MCP client] --> MCP[Python MCP server] --> API
  API --> Search[Repository search]
  Search <--> DB[(PostgreSQL + pgvector)]
  API --> Sources[GitHub / Jira / Confluence / logs]
  Search --> Triage[Evidence triage]
  Sources --> Triage
  Sources --> Risk[PR analyst]
  Triage --> Investigator
  Risk --> Investigator
  Investigator --> Tests[Test designer] --> Evaluation[Evaluator]
  Evaluation --> Draft[Stored proposal]
  Draft --> Human{Operator approval}
  Human -->|Approved and head unchanged| Comment[GitHub PR comment]
  Human -->|Rejected| Closed[No write]
```

LangGraph runs evidence selection and diff analysis in parallel. The investigator combines their results, the test designer generates steps and expected outcomes, and the evaluator checks citations and completeness. The graph has no write tools. An operator can publish one review comment. ReviewerAI never applies patches, merges pull requests or executes generated tests.

## Connect a live repository

Copy [`.env.example`](.env.example) to `.env` at the repository root. Compose reads it on startup. Use a new URL-safe `POSTGRES_PASSWORD` **before first use** for live data. An existing volume retains its original password.

| Setting | Purpose |
| --- | --- |
| `REVIEWER_REPO` | One GitHub `owner/name` per deployment |
| `REVIEWER_READER_KEY` and `REVIEWER_OPERATOR_KEY` | Distinct random API keys of at least 24 non-space ASCII characters. Generate each with `python -c "import secrets; print(secrets.token_urlsafe(32))"` |
| `GITHUB_TOKEN` | Read repository contents, issues and PRs. Indexing makes one request per eligible file plus metadata requests |
| `GITHUB_WRITE_TOKEN` | Optional separate token scoped to creating PR comments. Omit for read-only deployments |
| `OLLAMA_URL` | Optional trusted Ollama endpoint serving `all-minilm` for 384-dimensional neural embeddings. Run `ollama pull all-minilm` on the model host first |
| `JIRA_BASE_URL`, `ATLASSIAN_EMAIL`, `ATLASSIAN_API_TOKEN` | Optional Atlassian Cloud tenant such as `https://example.atlassian.net` and read credentials |
| `JIRA_PROJECT` and `CONFLUENCE_PAGE_IDS` | Jira project key and up to ten comma-separated Confluence page IDs. Enable independently |
| `GEMINI_API_KEY` and `GEMINI_MODEL` | Optional live Gemini generation. The default model alias is `gemini-flash-latest` |
| `GEMINI_INPUT_USD_PER_MILLION` and `GEMINI_OUTPUT_USD_PER_MILLION` | Optional flat rates for cost estimates. Use rates for the selected model |

Restart with `docker compose up -d --build --wait`. Select **Connect**, enter the ReviewerAI operator key and open **Connect** again to **Build index**. Select the live repository, enter a question, and optionally attach a PR number or sanitized log excerpt. Rebuild the index after changes to source or embedding provider. The browser holds its key in memory until disconnect or reload.

**Access and storage.** A reader can search, investigate and view shared runs and audit events for the configured repository. Operators also index and decide on pending comments. Anonymous sessions have only isolated demo data and simulated decisions. Keep operator credentials out of MCP clients. Treat live workspace members as authorized readers of all configured sources. See [deployment notes](docs/agent.md) for data flows, safeguards and limits.

## Connect an MCP client

Start the Compose stack first. Supply an absolute path to the checkout as the project directory in your client's stdio configuration.

```json
{
  "mcpServers": {
    "reviewerai": {
      "command": "docker",
      "args": ["compose", "--project-directory", "/absolute/path/ReviewerAI", "run", "--rm", "--no-deps", "-T", "mcp"]
    }
  }
}
```

Try `workspace_status`, `search_repository`, `investigate_incident`, `review_pull_request` and `get_investigation`. Search, investigation and PR tools default to `demo=true`. For live access, configure the reader key and explicitly pass `demo=false`. A live investigation appears in the operator's web history for review. Demo history belongs to the originating browser or MCP process.

## Local development

Use Python 3.12, Node.js 24 and npm. Run the API from `agent/` in a virtual environment. Activate with `.venv\Scripts\Activate.ps1` on Windows or `source .venv/bin/activate` on macOS and Linux.

```sh
cd agent
python -m venv .venv
# Activate the virtual environment here
python -m pip install -r requirements-dev.txt
python -m uvicorn reviewer.api:app --host 127.0.0.1 --port 8000
```

In another terminal, run `npm ci` then `npm run dev` in `frontend/`. Open [the agent route](http://localhost:5173/agent). Vite proxies `/api/v2` to FastAPI. Run `python -m reviewer.mcp_server` from the activated `agent/` directory for a native stdio server. It connects to `http://127.0.0.1:8000/api/v2` unless `REVIEWER_API_URL` is set.

Native processes read environment variables. Without `DATABASE_URL`, use one worker. Runs and events use `reviewer.sqlite3` while the source index is in memory. Set `DATABASE_URL` to a PostgreSQL URL with pgvector for durable search. See [interactive API docs](http://127.0.0.1:8000/docs).

| Directory | Checks |
| --- | --- |
| `agent/` | `python -m pytest -q`, `ruff check .` and `ruff format --check .`. Set `TEST_DATABASE_URL` to a disposable pgvector database for the database test |
| `frontend/` | `npm test` and `npm run build`. The build also runs the TypeScript checker |
| `backend/` | `npm ci` and `npm run test:coverage` with `NODE_ENV=test` and a development `JWT_SECRET` |

## Existing installations

The original [v1 setup](https://github.com/reyazatdtu/ReviewerAI/blob/e7b630de67becba5a6159f892f8322cc12cbbd12/README.md) and [Express API reference](docs/openapi.yaml) apply to the legacy dashboard. Its MongoDB history, OAuth and GitHub App credentials stay separate. The default Vite build adds `/agent` and links from existing PRs. Route `/api/v2/*` to FastAPI before routing `/api/*` to Express. The standalone Docker build serves the agent at `/` and `/agent`. It does not require MongoDB or the Express backend.

[MIT license](LICENSE)
