// Facts about the project, taken from README.md and the PRD. Quoted lists are copied from the README.

export const PRD_LINK = {
  label: 'PRD-CH11-AGENT-RUNTIME-SDK',
  path: 'PRDs/PRD-CH11-AGENT-RUNTIME-SDK.md',
  note: 'The PRD sits in the PRDs folder of the course repository, beside the project folders. The README links it as ../../../PRDs/PRD-CH11-AGENT-RUNTIME-SDK.md.',
};

export const PURPOSE =
  'A framework-neutral runtime for agents. It runs a registered agent under step, token and time budgets, stops a run with a typed reason when a budget is used up, honours a cancellation request before the next step, and writes every step to an ordered event trail that can be replayed. The runtime holds no tools of its own: the host supplies them.';

export const IMPLEMENTED: string[] = [
  'Validated AgentSpec with name, allowed tools, max_steps, token_budget and time_budget_s (FR1).',
  'start_run and Runtime.run return a RunResult with the run id, state, stop reason, answer and usage (FR2). A CancellationToken carries the cancel request.',
  'Typed stop reasons for the step, token and time budgets (FR3).',
  'Cancellation honoured between steps, reported as cancelled (FR4).',
  'Ordered, idempotent run event trail with replay (FR5).',
  'REST API with Swagger UI at /docs and OpenAPI at /openapi.json, and an MCP server over the same service functions.',
  'Docker compose stack with the API and PostgreSQL 16 (pgvector image) holding the run_events and records tables.',
];

/** Copied from the "Not exercised" section of README.md. */
export const NOT_EXERCISED: string[] = [
  'No test calls AWS. BedrockModel, CloudWatchMetrics and DynamoDBEventStore are written against the boto3 API but are not run; they are used only when their settings are switched on.',
  'PostgresStore is not run by the unit suite. The compose stack exercises it.',
  'The time budget is checked between steps, not inside a model or tool call. A single slow call can overrun it.',
  'Per-tool timeout_ms is declared but not enforced by the runtime; a host adapter must enforce it.',
  'Retries are not implemented. Writes are idempotent on (run_id, seq), but the event store\'s behaviour under concurrent writers is not load-tested.',
  'Production scaling of the event store, a load test of the budgets, and the AWS deployment (Lambda or AgentCore Runtime host, infrastructure as code, dashboards, runbook) are out of scope, as the PRD says.',
  'No production-readiness claim is made from these local tests.',
];

export type CriterionStatus = 'Met offline' | 'Met in compose check' | 'Not exercised';

export interface Criterion {
  id: string;
  text: string;
  status: CriterionStatus;
  evidence: string;
}

/** Acceptance criteria from PRD section 8, with the status the offline suite supports. */
export const CRITERIA: Criterion[] = [
  {
    id: 'AC1',
    text: 'Every budget breach stops the run with the matching reason in 100% of unit tests.',
    status: 'Met offline',
    evidence: 'tests/unit/test_budgets.py, test_ac1_* (step, token and time breaches)',
  },
  {
    id: 'AC2',
    text: 'A cancellation request takes effect within one step, and the run reports itself as cancelled.',
    status: 'Met offline',
    evidence: 'tests/unit/test_cancellation.py, test_ac2_*',
  },
  {
    id: 'AC3',
    text: 'Replaying a stored event trail reproduces the same step order.',
    status: 'Met offline',
    evidence: 'tests/unit/test_replay.py, test_ac3_*',
  },
  {
    id: 'AC4',
    text: 'The unit suite runs with no AWS credentials.',
    status: 'Met offline',
    evidence: 'tests/unit/test_offline.py, test_ac4_* (fails if any boto3 client or resource is created)',
  },
];
