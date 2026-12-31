# ch11: Agent Runtime SDK with Budgets and Cancellation

A framework-neutral runtime for agents. It runs a registered agent under **step, token and time budgets**,
stops a run with a **typed reason** when a budget is used up, honours a **cancellation request** before the
next step, and writes every step to an **ordered event trail** that can be replayed. The runtime holds no
tools of its own: the host supplies them. The demo tools are test doubles.

PRD: [PRD-CH11-AGENT-RUNTIME-SDK](../../../PRDs/PRD-CH11-AGENT-RUNTIME-SDK.md)

## Architecture and flow diagrams

Full diagrams, each with a short description, are in `docs/`: [architecture](docs/architecture.md),
[request flow](docs/request-flow.md), [agentic flow](docs/agentic-flow.md),
[MCP and agent invocations](docs/mcp-agent-invocations.md).

```mermaid
flowchart LR
  API["FastAPI app/main.py"] --> Svc["app/agent.py service functions"]
  MCP["MCP server app/mcp_server.py"] --> Svc
  Svc --> RT["Runtime loop app/agent.py"]
  RT --> Model["app/llm.py ChatModel"]
  RT --> Tools["app/tools.py host tools (doubles)"]
  RT --> Store["app/store.py Store"]
```

```mermaid
sequenceDiagram
  participant C as Caller
  participant API as app/main.py
  participant RT as Runtime
  participant ES as Store
  C->>API: POST /v1/runs with X-Tenant-Id and X-Permissions
  API->>RT: start_run
  RT->>ES: run.started, then run.step per model turn
  RT->>ES: run.succeeded, run.failed or run.cancelled
  API-->>C: 201 with state and stop_reason
```

```mermaid
stateDiagram-v2
  [*] --> Running
  Running --> Running: step completes within budgets
  Running --> Succeeded: model answers
  Running --> Failed: step, token or time budget, or model error
  Running --> Cancelled: cancellation seen before a step
  Succeeded --> [*]
  Failed --> [*]
  Cancelled --> [*]
```

```mermaid
sequenceDiagram
  participant H as MCP host
  participant MCP as app/mcp_server.py
  H->>MCP: run.events(tenant_id, permissions, run_id, after)
  MCP-->>H: ordered events with seq
```

## Architecture

- `app/agent.py`: the contracts and the loop. `AgentSpec` (validated name, tool list, `max_steps`,
  `token_budget`, `time_budget_s`), `RunState`, `StopReason`, `Usage`, `CancellationToken`, `Runtime`.
  One plain loop; no approval gate, so no LangGraph.
- `app/tools.py`: test-double tools (`catalog.lookup` read-only, `notes.write` needs `notes:write`), plus the
  masking that every event passes through (card, phone, account and email values).
- `app/llm.py`: `OfflineModel` (deterministic, the default) and `BedrockModel` (Converse, only when
  `RUNTIME_MODEL_PROVIDER=bedrock`).
- `app/store.py`: `MemoryStore` (tests, local demo), `PostgresStore` (compose stack) and `DynamoDBEventStore`
  (the PRD's AWS event store, only when `RUNTIME_STORE_BACKEND=dynamodb`). Event writes are idempotent on `(run_id, seq)`.
- `app/mcp_server.py`: FastMCP server over the same service functions.
- `app/main.py`: FastAPI app. Tenant and permissions come from the `X-Tenant-Id` and `X-Permissions` headers,
  set by the gateway, never from the body. Permissions are denied by default.

### Stop reasons

| Stop reason | Terminal event | State |
|---|---|---|
| `completed` | `run.succeeded` | succeeded |
| `step_budget_exceeded` | `run.failed` (after `run.budget_exceeded`) | failed |
| `token_budget_exceeded` | `run.failed` (after `run.budget_exceeded`) | failed |
| `time_budget_exceeded` | `run.failed` (after `run.budget_exceeded`) | failed |
| `cancelled` | `run.cancelled` | cancelled |
| `model_error` | `run.failed` | failed |

Failures are never reported as success. A denied tool call is recorded (`run.tool_denied`) and the run carries on.

## Endpoints

| Method | Path | Purpose | Permission |
|---|---|---|---|
| GET | `/health/live` | Liveness | none |
| GET | `/health/ready` | Readiness, model and store in use | none |
| GET | `/v1/tools` | Host tools, risk level and required permissions | none |
| GET | `/v1/agent-specs` | Registered agent specs | none |
| POST | `/v1/agent-specs` | Register a validated agent spec (201; 409 if the name exists; 422 for an unknown tool) | `agent:define` |
| POST | `/v1/runs` | Run a registered agent to its outcome (201) | `agent:run` |
| POST | `/v1/runs/{run_id}/cancel` | Request cancellation of an in-flight run (202; 404 if not in flight for this tenant) | tenant only |
| GET | `/v1/runs/{run_id}/events?after=&limit=` | Replay the ordered event trail | `run:read` |

Swagger UI: `/docs`. OpenAPI: `/openapi.json`. Every route has tags, a summary and typed models.
Errors use `{"code", "message"}`. Missing `X-Tenant-Id` returns 401.

## MCP tools

- `tool.list()`: the host tools with risk and permissions.
- `agent.list()`: the registered agent specs.
- `agent.run(tenant_id, permissions, agent_name, task)`: run an agent (needs `agent:run`).
- `run.events(tenant_id, permissions, run_id, after)`: replay a run's trail (needs `run:read`).

The host that calls the MCP server sets `tenant_id` and `permissions`; the model does not.

## Run it

Unit tests (no Docker, no AWS credentials):

```
python -m venv .venv && . .venv/bin/activate
pip install -e ".[test]"
python -m pytest -q tests/unit --cov=app --cov-report=term
```

Compose stack (one command starts the API, PostgreSQL and the console):

```
docker compose up --build
```

| Service | Host port | What it is |
|---|---|---|
| `ui` | 18011 | React console (menus below). Proxies `/v1`, `/health`, `/openapi.json` and `/docs` to the API |
| `api` | 19011 | FastAPI runtime. Swagger UI at `http://localhost:19011/docs` |
| `postgres` | 25011 | pgvector Postgres 16 holding the `records` and `run_events` tables |

```
curl http://localhost:19011/health/live
curl -X POST http://localhost:19011/v1/runs \
  -H 'X-Tenant-Id: tenant-demo' -H 'X-Permissions: agent:run,run:read' \
  -H 'Content-Type: application/json' \
  -d '{"agent_name":"catalog-helper","task":"find the example widget"}'
open http://localhost:18011
```

The Postgres password in `docker-compose.yml` is for the local demo database only.

## UI

The console is in `ui/`: Vite, React 18 and TypeScript, built on the same shell as the platform console in
`ch30-agent-studio-ui`. It runs on **port 18011** and needs no backend for its offline tests.
`npm ci`, `npm test` and `npm run build` run inside `ui/`. The dev server (`npm run dev`) also proxies the
API, to `http://localhost:19011` unless `API_PROXY_TARGET` is set.

Left menu, in order:

- **Overview**: live status cards (API, model, store, tools, agents), the budgets of the first registered agent, an animated SVG of the request path and of the loop's checks, and the six stop reasons.
- **API reference**: every operation from `/openapi.json`, with method, path, summary, tags, request and response models and status codes. A link opens Swagger UI at `/docs`.
- **Knowledge Base**
  - **Term glossary**: 21 terms from this project, each with its definition and where it appears in the code.
  - **About this Project**: purpose, the PRD, what is implemented, the README's "Not exercised" list, and the PRD's acceptance criteria with a status each.
  - **Tools & Frameworks**: each library, framework and image the project uses, with its version and role. No Azure entries.
  - **Code explainer**: the code layout file by file, the request flow of `POST /v1/runs`, and short excerpts copied from the real files.
- **Check My Understanding** (bottom of the left menu): 9 multiple-choice questions, each with four options, one right answer and an explanation that names the file to read.

Tests for the console (`ui/src`, vitest, offline): glossary and quiz content, every route of the API from
a copy of the real `/openapi.json` (`ui/src/test/fixtures/openapi.json`), routing for each menu item, and the quiz scoring.

## Tests

Measured in this pass: **83 passed**, line coverage **87%** of `app/` (641 statements, 84 missed). The missed
lines are mostly the AWS adapters (`BedrockModel`, `CloudWatchMetrics`, `DynamoDBEventStore`) and the
`PostgresStore` branch, which the offline suite does not run.

Console (`ui/`): `npm test` runs 46 offline vitest tests (glossary, quiz, API reference from the real
`/openapi.json` copy, routing for each menu item, Overview and knowledge pages); `npm run build` type-checks and
builds. Coverage of `ui/src` is about 95% of lines; the thresholds in `ui/vite.config.ts` are 85% lines and functions.

Acceptance criteria covered offline (test names in `tests/unit/`):

- AC1, every budget breach stops the run with the matching reason: `test_ac1_step_budget_breach_stops_with_step_reason`,
  `test_ac1_token_budget_breach_stops_with_token_reason`, `test_ac1_time_budget_breach_stops_with_time_reason`,
  `test_ac1_each_breach_writes_a_budget_event_with_the_limit`, and the exact-budget boundary test.
- AC2, cancellation takes effect within one step: `test_ac2_cancel_during_a_step_takes_effect_before_the_next_step`,
  plus `test_cancel_before_the_first_step_runs_no_step`.
- AC3, replay reproduces the step order: `test_ac3_replay_reproduces_the_same_step_order`,
  `test_ac3_steps_are_numbered_in_order_with_no_gaps`.
- AC4, the unit suite runs with no AWS credentials: `test_ac4_default_settings_run_the_full_flow_without_aws`
  (fails if any boto3 client or resource is created).
- FR1 (validated AgentSpec): `test_agent_spec_rejects_invalid_values`. FR4 (cancel via the tenant-scoped
  registry): `test_request_cancel_reaches_only_the_owning_tenant`. FR5 (ordered trail): `test_replay.py`.
- Deny by default and masking: `test_policy.py`, `test_tools_and_llm.py`. API and MCP: `test_api.py`, `test_mcp.py`.

## Not exercised

- No test calls AWS. `BedrockModel`, `CloudWatchMetrics` and `DynamoDBEventStore` are written against the
  boto3 API but are not run; they are used only when their settings are switched on.
- `PostgresStore` is not run by the unit suite. The compose stack exercises it, and that stack was **not started**
  in this pass (the Docker daemon was not running). `docker compose config` was checked and parsed without error.
- The time budget is checked between steps, not inside a model or tool call. A single slow call can overrun it.
  Per-tool `timeout_ms` is declared but not enforced by the runtime; a host adapter must enforce it.
- Retries are not implemented. Writes are idempotent on `(run_id, seq)`, but the event store's behaviour under
  concurrent writers is not load-tested.
- Production scaling of the event store, a load test of the budgets, and the AWS deployment (Lambda or
  AgentCore Runtime host, infrastructure as code, dashboards, runbook) are out of scope, as the PRD says.
- No production-readiness claim is made from these local tests.

## Deviations from the PRD

- The PRD names AWS Lambda or Amazon Bedrock AgentCore Runtime as the host. This project runs the loop in-process
  behind FastAPI and FastMCP; a Lambda or AgentCore wrapper is not written.
- Azure is not used, per the project conventions. AWS services appear only as adapters that are not run offline.
- The monorepo reference imports a shared `agentic-core` package. This standalone project does not depend on it.

## Check My Understanding

1. **What happens when the step budget is used up?**
   The loop checks `steps >= max_steps` before starting a new step. It then writes `run.budget_exceeded` with
   `budget: "steps"`, and a `run.failed` event with `stop_reason: step_budget_exceeded`. The state is `failed`.

2. **Why is the token check done after the model call and not before it?**
   Token use is known only when the model returns its counts. The runtime adds the counts and compares the total
   with `token_budget`. A total equal to the budget is allowed; one above it stops the run before the answer is
   accepted.

3. **If a cancellation request arrives while a tool is running, how many more model turns happen?**
   None. The cancellation token is checked at the top of the loop, before the next step. The current tool call
   finishes, then the run writes `run.cancelled` with `stop_reason: cancelled`.

4. **Why can a caller not cancel another tenant's run?**
   `request_cancel(run_id, tenant_id)` looks up the in-flight entry and returns False unless the stored tenant
   matches. The API then returns 404, so the caller learns nothing about whether the run exists.

5. **Why does the runtime deny a tool that the agent did not list, even if the model asks for it?**
   Deny by default. The tool must be in `AgentSpec.tools`, exist in the host's tool map, and the caller's
   permissions must cover the tool's `required_permissions`. The model cannot widen its own tool list. The
   denial is written as `run.tool_denied` and the loop continues.

6. **How does a stored run give the same step order when replayed on a restarted process?**
   Each event has a per-run `seq` starting at 1 and written in order. Replay reads events by `(tenant, run, seq)`
   from the store, so the order does not depend on the process that wrote them. `step_trail` gives the
   `(step, event type)` sequence that the tests compare.

7. **Why is an event append safe to retry?**
   Events are keyed by `(run_id, seq)`. A second append of the same key is ignored (`ON CONFLICT DO NOTHING` in
   PostgreSQL, a conditional put in DynamoDB, a dict check in memory). A retry cannot create a duplicate step.

8. **Why is LangGraph not used here?**
   The PRD has no workflow branching or approval gate. A plain loop with typed stop reasons is enough, and it
   keeps the runtime framework-neutral.

9. **Why are metrics dimensions limited to agent name, stop reason and budget name?**
   Personal data must not appear in metric attributes (PRD section 6). The run's task text and answers are not
   metric dimensions, and the unit test checks that no dimension contains `@`.

## Screenshots

**Compose verification (31 Dec 2026):** `docker compose up --build` started the API and PostgreSQL containers, and `GET http://localhost:19011/health/live` returned HTTP 200. Statements elsewhere in this README that say the stack was not run describe the original build pass; this check ran afterwards.

![Swagger UI](docs/screenshots/swagger.png)

Swagger UI (`/docs`), captured from the running docker compose stack.

**UI screenshots** (headless Chrome against the running compose `ui` service on port 18011; the API behind it is on 19011):

| Screen | File |
|---|---|
| Overview: status cards, budgets, animated runtime flow | ![Overview](docs/screenshots/ui-overview.png) |
| API reference: every operation from `/openapi.json` | ![API reference](docs/screenshots/ui-api-reference.png) |
| Knowledge Base: term glossary | ![Term glossary](docs/screenshots/ui-knowledge-glossary.png) |
| Knowledge Base: About this Project | ![About this Project](docs/screenshots/ui-knowledge-about.png) |
| Knowledge Base: Tools & Frameworks | ![Tools and frameworks](docs/screenshots/ui-knowledge-tools.png) |
| Knowledge Base: Code explainer | ![Code explainer](docs/screenshots/ui-knowledge-code.png) |
| Check My Understanding | ![Check My Understanding](docs/screenshots/ui-check-my-understanding.png) |

