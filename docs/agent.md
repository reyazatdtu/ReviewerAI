# ReviewerAI 2.0 deployment notes

## Request flow

The workspace and stdio adapter use the same `/api/v2` service. Keep the web app and API on the same origin. FastAPI exposes the schema at `/openapi.json` and reports readiness after initialization at `/healthz`. The demo works without external credentials.

```sh
curl -fsS http://127.0.0.1:8000/api/v2/investigate \
  -H 'Content-Type: application/json' \
  -d '{"demo":true,"question":"Why did payment authorization fail after deployment?"}'
```

For live API requests use `Authorization: Bearer <ReviewerAI key>`. Omit the header for demo access. Keep the session cookie across requests to retrieve demo history.

| Method and path under `/api/v2` | Input or result |
| --- | --- |
| `GET /status` | Role, tools, configured sources and index state |
| `POST /index` | Operator only. Atomically replace the configured repository snapshot |
| `POST /search` | `{"demo":false,"query":"where are payments authorized?","limit":6}` |
| `POST /investigate` | `{"demo":false,"question":"Investigate PAY-184","pr_number":42,"logs":"status=504 provider_p95_ms=1200"}`. PR and logs are optional |
| `GET /runs` and `GET /runs/{id}` | Latest 50 accessible summaries or full saved investigation |
| `POST /runs/{id}/decision` | An operator submits `{"action":"reject"}` or `{"action":"approve"}`. The endpoint rejects extra fields. Demo approval is always simulated |
| `GET /audit` | Latest 100 scoped tool events, including role, outcome and run identifiers |

## Approval boundary

A draft stores the exact comment, PR, repository and head revision with its evidence. Publication requires an open PR, a configured write credential and an explicit operator action. The MCP adapter has no approval, indexing or publishing tool. Keep the operator key exclusively in the human review channel.

The database changes a pending decision to publishing and writes its audit event in the same transaction. Only one concurrent request can claim it. The publisher rechecks the PR head and open state, then submits a single GitHub issue comment. A new commit can still arrive between the check and GitHub accepting the comment. A stale proposal must be regenerated. A failed or interrupted publication is never retried automatically. Inspect GitHub before initiating another review if a run remains in `publishing` or `failed`.

## Evidence and search limits

- The live index reads a single default-branch revision. It includes common source, configuration and documentation files. It excludes binary data, symlinks, submodules, non-UTF-8 files, files over 256 KiB, generated and vendor directories, lockfiles and common secret filenames. More than 300 eligible files, 6 MiB of source, 4,000 chunks or a truncated GitHub tree abort the rebuild and keep the previous snapshot.
- Files are split into overlapping sections of up to 48 lines and 1,600 characters. Search ranks 384-dimensional vectors by cosine similarity. Demo and default offline operation use signed feature hashing, identifier splitting and a small engineering synonym vocabulary. For neural semantic search, set `OLLAMA_URL` to a trusted Ollama host with `all-minilm`. Live source chunks and queries go to that host. Reindex after changing provider.
- The PR connector reads at most 100 changed files with 4,000 characters per eligible patch. Commit previews cover the latest three default-branch commits. GitHub issue lookup uses explicit `#123` references or ranks the 50 most recent issues and PRs after excluding PRs. Jira uses up to five explicit project keys or ranks the last 40 project issues. Confluence reads up to ten configured page IDs. No deployment system is connected. Supply a PR and sanitized log excerpt to tie an incident to the deployed version.
- Failed sources produce warnings. Treat findings as hypotheses and compare them with the linked files. Direct issue, commit and PR retrieval still works without a code index.

## Models and evaluation

The graph runs evidence triage and PR analysis in parallel. The investigator uses local rules for reduced millisecond deadlines and changed HTTP routes. For other changes it proposes reproduction steps. The test designer creates scenarios with expected outcomes. Generated scenarios require implementation and execution in the target project's own test suite.

Live Gemini mode sends the question, up to twelve selected evidence excerpts, up to ten patch excerpts, risk information and extracted log metrics to the configured model. Each evidence or patch excerpt is limited to 1,500 characters. Model output must match a schema and cite available evidence. Invalid output or a provider failure triggers the local fallback, visible in the agent trace. Always inspect the preview before publishing, especially for private issues and internal documentation.

The evaluation score measures citation coverage, source diversity, explicit references, implementation context and distinct test outcomes. It cannot verify that a diagnosis is correct. PR risk separately considers sensitive paths, missing tests, patch availability, size and recognized changes. Medium starts at 30, high at 65. Risk is unknown without changed files.

Usage records provider input and output tokens including thinking tokens when returned. Estimated cost equals the weighted sum of counts times configured rates divided by one million. Missing usage or pricing makes the estimate unavailable. Local processing has zero model cost. Estimates exclude infrastructure, pricing tiers, taxes and discounts.

## Operating the service

Compose binds the web port to loopback and keeps PostgreSQL internal. The app initializes tables and the vector extension at startup. For a managed database, preinstall pgvector and grant the service schema access. Use a separate database for each workspace. Treat the default Compose database password as local demo data only. Use URL-safe credentials in the connection string.

This version uses shared role keys. The audit log identifies roles, not individual employees. Anyone with a live reader key can see all of that repository's stored investigations and connected excerpts. Redaction catches common secret patterns but is incomplete. Stored snapshots, logs, reports and database backups can contain sensitive information. Keep the service private, use authorized data, rotate keys, control backups and define a retention policy. Runs and events persist until removed administratively. The demo cookie scopes history and does not delete records on expiry.

Before exposing the service to a wider team, add a trusted identity gateway, TLS, request and rate limits, restricted database credentials and an external audit sink as needed. Avoid exposing the legacy Express publisher alongside the 2.0 service if all writes must use the new approval workflow. The v1 dashboard has a separate authentication and review path.
