// File-by-file explanation of the project. Every excerpt is copied verbatim from the file named in
// `file` (checked by scripts in the project's test pass). Excerpts are short on purpose.

export interface CodeExcerpt {
  file: string;
  caption: string;
  code: string;
}

export interface CodeFile {
  file: string;
  role: string;
  points: string[];
  excerpt?: CodeExcerpt;
}

export const CODE_FILES: CodeFile[] = [
  {
    file: 'app/agent.py',
    role: 'The contracts and the runtime loop. The heart of the SDK.',
    points: [
      'AgentSpec is the validated, frozen contract for one agent.',
      'Runtime.run registers the run in an in-flight table, then _execute loops: cancel check, time check, step check, model turn, token check, then answer or tool call.',
      'Every step is written through _EventLog, which numbers events with seq and masks their data.',
    ],
    excerpt: {
      file: 'app/agent.py',
      caption: 'The spec: frozen, unknown fields rejected, budgets bounded by the model.',
      code: `class AgentSpec(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    name: str = Field(pattern=AGENT_NAME_PATTERN, examples=["catalog-helper"])
    max_steps: int = Field(default=8, ge=1, le=50, description="Model turns allowed in one run.")
    token_budget: int = Field(default=20000, ge=1, le=500000, description="Prompt plus completion tokens.")`,
    },
  },
  {
    file: 'app/main.py',
    role: 'The FastAPI application. Routes, error envelope, and the gateway headers.',
    points: [
      'get_tenant reads X-Tenant-Id and returns 401 when it is missing. get_permissions splits X-Permissions into a set.',
      'Every route declares tags, a summary and response models, so Swagger and /openapi.json document it.',
      'Errors go through one handler that returns {"code", "message"}.',
    ],
    excerpt: {
      file: 'app/main.py',
      caption: 'The tenant comes from a header the gateway sets, never from the body.',
      code: `def get_tenant(request: Request) -> str:
    tenant = request.headers.get("X-Tenant-Id")
    if not tenant:
        raise HTTPException(status_code=401, detail={"code": "unauthenticated", "message": "X-Tenant-Id header is required"})`,
    },
  },
  {
    file: 'app/store.py',
    role: 'Storage for agent specs (records) and the run event trail.',
    points: [
      'The Store protocol has five methods. MemoryStore serves tests; PostgresStore is the compose stack; DynamoDBEventStore is the AWS adapter used only when configured.',
      'append_event is idempotent on (run_id, seq). A second write of the same key is ignored.',
    ],
    excerpt: {
      file: 'app/store.py',
      caption: 'PostgreSQL ignores a repeated (run_id, seq); the database enforces the rule.',
      code: `            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s::jsonb) ON CONFLICT (run_id, seq) DO NOTHING",`,
    },
  },
  {
    file: 'app/tools.py',
    role: 'Host tools (test doubles) and the masking applied to everything the trail stores.',
    points: [
      'A Tool pairs a ToolSpec (name, risk, required permissions, enabled flag) with a plain function (store, args) -> dict.',
      'mask_sensitive replaces card-like numbers, international phones, ACC account numbers and emails.',
      'Side effects happen only in these functions; notes_write is the one write, and it needs notes:write.',
    ],
    excerpt: {
      file: 'app/tools.py',
      caption: 'The masking every event passes through.',
      code: `def mask_sensitive(text: str) -> str:
    """Mask card, phone, account and email values before they reach an event, reply or store."""
    text = CARD_RE.sub(lambda m: "**** **** **** " + re.sub(r"\\D", "", m.group(0))[-4:], text)`,
    },
  },
  {
    file: 'app/llm.py',
    role: 'The model adapter. The runtime needs only decide(); the default needs no network.',
    points: [
      'OfflineModel is a rule-based planner: it asks for one catalog lookup if allowed, then answers from the result.',
      'BedrockModel calls the Bedrock Converse API. It is built only when RUNTIME_MODEL_PROVIDER=bedrock and is not run by the tests.',
    ],
    excerpt: {
      file: 'app/llm.py',
      caption: 'The deterministic default model.',
      code: `class OfflineModel:
    """Rule-based planner: looks up the catalog once if it may, then answers from the result."""

    name = "offline-deterministic-v1"`,
    },
  },
  {
    file: 'app/mcp_server.py',
    role: 'The MCP server (FastMCP). It exposes the same service functions as the REST routes.',
    points: [
      'Four tools: tool.list, agent.list, agent.run and run.events.',
      'The tenant and permissions are arguments set by the calling host, so the model cannot widen them.',
    ],
    excerpt: {
      file: 'app/mcp_server.py',
      caption: 'agent.run takes the tenant and permissions from its caller.',
      code: `@mcp.tool(name="agent.run")
def agent_run(tenant_id: str, permissions: list[str], agent_name: str, task: str) -> dict[str, Any]:`,
    },
  },
  {
    file: 'app/config.py',
    role: 'Settings from environment variables with the RUNTIME_ prefix.',
    points: [
      'Defaults are offline: store_backend=memory, model_provider=offline, metrics_provider=null.',
      'docker-compose.yml switches the API to the postgres store.',
    ],
    excerpt: {
      file: 'app/config.py',
      caption: 'Environment prefix and unknown variables ignored.',
      code: `    model_config = SettingsConfigDict(env_prefix="RUNTIME_", extra="ignore")`,
    },
  },
  {
    file: 'app/seed.py',
    role: 'Synthetic demo data: a three-item catalog and one agent spec, catalog-helper.',
    points: ['seed runs at startup and writes only what is missing, so restarts do not duplicate data.'],
  },
  {
    file: 'tests/unit/',
    role: 'The offline suite. It needs no Docker and no AWS credentials.',
    points: [
      'test_budgets.py, test_cancellation.py and test_replay.py carry the acceptance criteria AC1 to AC3.',
      'test_offline.py (AC4) fails if the default settings create any boto3 client or resource.',
      'test_api.py and test_mcp.py check status codes, validation, the error envelope and the tool list.',
      'test_policy.py and test_tools_and_llm.py check deny-by-default, masking and the offline model.',
    ],
  },
  {
    file: 'Dockerfile and docker-compose.yml',
    role: 'The API image (python:3.12-slim, non-root) and the compose stack.',
    points: [
      'Compose runs postgres (pgvector/pgvector:pg16, host port 25011), api (host port 19011) and ui (host port 18011).',
      'The ui service waits for the api healthcheck, then serves the built console and proxies /v1, /health, /openapi.json and /docs.',
    ],
  },
  {
    file: 'ui/',
    role: 'This console: Vite, React 18 and TypeScript, with the menus that explain the runtime.',
    points: [
      'src/api/client.ts is the only code that calls the API. src/lib/openapi.ts groups operations for the API reference.',
      'src/content/ holds the glossary, the About page, the tools list, this explainer and the quiz. No backend is needed to render them.',
    ],
  },
];

export interface FlowStep {
  label: string;
  where: string;
  detail: string;
}

/** The request flow of one run, from POST /v1/runs to the response. */
export const REQUEST_FLOW: FlowStep[] = [
  { label: 'Gateway headers', where: 'app/main.py, get_tenant and get_permissions', detail: 'X-Tenant-Id and X-Permissions arrive from the gateway. The body is never trusted for them.' },
  { label: 'Permission check', where: 'app/agent.py, start_run', detail: 'Without agent:run the call raises NotAllowed, which becomes a 403.' },
  { label: 'Agent lookup', where: 'app/agent.py, start_run and _spec_from_record', detail: 'The spec is read from the store. An unknown name raises NotFound, a 404.' },
  { label: 'In-flight registry', where: 'app/agent.py, Runtime.run', detail: 'The run id and its CancellationToken are held under a lock until the run ends, so a cancel can find it.' },
  { label: 'Loop', where: 'app/agent.py, Runtime._execute', detail: 'Before each step: cancel check, time budget, step budget. Then a model turn, then the token budget.' },
  { label: 'Tool call', where: 'app/agent.py, Runtime._call_tool', detail: 'Allowed only when listed, enabled and permitted. Denials and tool errors are recorded and the loop continues.' },
  { label: 'Event trail', where: 'app/agent.py, _EventLog.emit, then Store.append_event', detail: 'Each event gets the next seq and masked data, and is written once per (run_id, seq).' },
  { label: 'Terminal state', where: 'app/agent.py, Runtime._finish', detail: 'Writes run.succeeded, run.failed or run.cancelled with the stop reason and usage, then returns a RunResult.' },
  { label: 'Response', where: 'app/main.py, create_run', detail: 'The result is returned as RunOut with status 201. The same trail can be read later with GET /v1/runs/{run_id}/events.' },
];
