// Terms from this project's own domain. Each location names a real file and symbol in ../app.

export interface GlossaryEntry {
  term: string;
  definition: string;
  location: string;
}

export const GLOSSARY: GlossaryEntry[] = [
  {
    term: 'Agent runtime',
    definition:
      'The plain loop that runs one registered agent. Each step is one model turn, each tool call is recorded, and the loop ends with a typed stop reason.',
    location: 'app/agent.py, class Runtime, method _execute',
  },
  {
    term: 'AgentSpec',
    definition:
      'A validated, frozen model of an agent: its name (lowercase, pattern-checked), the tool names it may call, max_steps (1 to 50), token_budget and time_budget_s. Unknown fields are rejected.',
    location: 'app/agent.py, class AgentSpec',
  },
  {
    term: 'Step budget',
    definition:
      'The maximum number of model turns in one run (max_steps). It is checked before each new step; reaching the limit stops the run with step_budget_exceeded.',
    location: 'app/agent.py, Runtime._execute (the steps >= spec.max_steps check)',
  },
  {
    term: 'Token budget',
    definition:
      'The limit on prompt plus completion tokens for one run. Tokens are added after each model turn; a total above the budget stops the run with token_budget_exceeded.',
    location: 'app/agent.py, Runtime._execute (usage.total_tokens > spec.token_budget)',
  },
  {
    term: 'Time budget',
    definition:
      'The wall-clock seconds one run may take (time_budget_s). It is checked between steps, not inside a model or tool call, so one slow call can overrun it.',
    location: 'app/agent.py, Runtime._execute (elapsed > spec.time_budget_s)',
  },
  {
    term: 'Stop reason',
    definition:
      'The typed reason a run ended: completed, cancelled, step_budget_exceeded, token_budget_exceeded, time_budget_exceeded or model_error.',
    location: 'app/agent.py, class StopReason',
  },
  {
    term: 'Run state',
    definition:
      'The terminal state of a run: running, succeeded, failed or cancelled. A budget breach or model error is failed, never succeeded.',
    location: 'app/agent.py, class RunState',
  },
  {
    term: 'Cancellation token',
    definition:
      'A flag that a cancel request sets. The loop reads it at the top of every iteration, so a cancelled run runs no further step.',
    location: 'app/agent.py, class CancellationToken; Runtime.request_cancel',
  },
  {
    term: 'Run event trail',
    definition:
      'The ordered list of run.* events for one run (run.started, run.step, run.tool_call, run.budget_exceeded and a terminal event). Each event carries a per-run seq number.',
    location: 'app/agent.py, class _EventLog; app/store.py, list_events',
  },
  {
    term: 'Replay',
    definition:
      'Reading a stored trail again, in seq order, with after and limit paging. The same trail gives the same step order whichever process reads it.',
    location: 'app/agent.py, function replay_run; app/main.py, route GET /v1/runs/{run_id}/events',
  },
  {
    term: 'Idempotent append',
    definition:
      'Writing an event whose (run_id, seq) already exists does nothing. A retried write cannot create a second step.',
    location: 'app/store.py, MemoryStore.append_event and PostgresStore.append_event (ON CONFLICT (run_id, seq) DO NOTHING)',
  },
  {
    term: 'Host tool',
    definition:
      'A plain function (store, args) returning a dict, described by a ToolSpec. The SDK holds no tools of its own; the host passes them in. The two tools here are test doubles.',
    location: 'app/tools.py, class Tool, class ToolSpec, function build_tools',
  },
  {
    term: 'Deny by default',
    definition:
      'A tool call runs only if the tool is in the agent spec, exists and is enabled, and the caller holds every required permission. Otherwise the run records run.tool_denied and continues.',
    location: 'app/agent.py, Runtime._call_tool',
  },
  {
    term: 'Risk level',
    definition:
      'The class of side effect a tool has: read_only, internal_write, external_write, destructive or financial. It is reported on each tool and in the run.tool_call event.',
    location: 'app/tools.py, RISK_LEVELS',
  },
  {
    term: 'Masking',
    definition:
      'Replacing card-like numbers, international phone numbers, ACC account numbers and email addresses with masked forms. It runs before events are stored and before answers are returned.',
    location: 'app/tools.py, function mask_sensitive and mask_data',
  },
  {
    term: 'Tenant',
    definition:
      'The owner of a run. It comes from the X-Tenant-Id header that the gateway sets. Replay and cancel only see runs of the caller\'s tenant.',
    location: 'app/main.py, function get_tenant',
  },
  {
    term: 'Permissions header',
    definition:
      'The X-Permissions header, a comma-separated list such as agent:run,run:read. Each action checks its own permission (agent:define, agent:run, run:read).',
    location: 'app/main.py, function get_permissions; app/agent.py, start_run and replay_run',
  },
  {
    term: 'ChatModel',
    definition:
      'The model interface the runtime calls: a name and a decide method that returns a ModelTurn (a tool call or an answer). OfflineModel is the deterministic default.',
    location: 'app/llm.py, class ChatModel, class OfflineModel',
  },
  {
    term: 'Store',
    definition:
      'The storage interface for agent specs (records) and run events. MemoryStore serves tests, PostgresStore the compose stack, and DynamoDBEventStore the AWS adapter.',
    location: 'app/store.py, class Store, build_store',
  },
  {
    term: 'Usage',
    definition:
      'Counters for one run: model_calls, tool_calls, prompt_tokens and completion_tokens. Its total is what the token budget compares.',
    location: 'app/agent.py, class Usage',
  },
  {
    term: 'MCP server',
    definition:
      'A FastMCP server that exposes tool.list, agent.list, agent.run and run.events. The calling host sets tenant_id and permissions, not the model.',
    location: 'app/mcp_server.py, the @mcp.tool functions',
  },
];
