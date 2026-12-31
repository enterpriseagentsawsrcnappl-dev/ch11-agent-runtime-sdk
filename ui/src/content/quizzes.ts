// Check My Understanding. Each question is answerable from this project's code or README.
// `correct` is the index in `options` (0 to 3) of the single right answer.

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correct: number;
  explanation: string;
  where: string;
}

export const QUESTIONS: QuizQuestion[] = [
  {
    id: 'q-step-budget',
    question: 'A run has used all max_steps model turns and the model has not answered. What happens next?',
    options: [
      'It runs one more step, then stops.',
      'It stops before the next step with step_budget_exceeded, and the state is failed.',
      'It marks the run succeeded using the last observation.',
      'It retries the model until the time budget runs out.',
    ],
    correct: 1,
    explanation:
      'The loop checks steps >= spec.max_steps at the top of each iteration. The breach writes run.budget_exceeded with budget "steps", then run.failed with step_budget_exceeded. A failure is never reported as success.',
    where: 'app/agent.py, Runtime._execute and _budget_stop',
  },
  {
    id: 'q-token-check',
    question: 'When does the runtime compare the token total with token_budget?',
    options: [
      'Before the model is called, using the length of the task.',
      'After each model turn, once that turn\'s prompt and completion tokens are added to the usage.',
      'Only at the end, after the answer is written.',
      'Never; tokens are reported but not enforced.',
    ],
    correct: 1,
    explanation:
      'Token counts come back with the model turn, so the loop adds them to usage and then compares usage.total_tokens with spec.token_budget. A total equal to the budget is allowed; a total above it stops the run.',
    where: 'app/agent.py, Runtime._execute (usage.total_tokens > spec.token_budget)',
  },
  {
    id: 'q-cancel-mid-tool',
    question: 'A cancel request arrives while a tool call is running. What happens?',
    options: [
      'The tool is interrupted at once and the run is marked failed.',
      'The current tool call finishes; the loop then stops before the next step and writes run.cancelled.',
      'The request is ignored until the run completes.',
      'The loop starts one more model turn before it checks the request.',
    ],
    correct: 1,
    explanation:
      'The cancellation token is read at the top of the loop, before each step. The tool call that is already running completes and is recorded. The next iteration sees the flag and calls _finish with CANCELLED.',
    where: 'app/agent.py, Runtime._execute and request_cancel; tests/unit/test_cancellation.py',
  },
  {
    id: 'q-cross-tenant-cancel',
    question: 'A caller from tenant B asks to cancel a run that belongs to tenant A. What does the API return?',
    options: [
      '202, and the run is cancelled.',
      '403 Forbidden, naming the owning tenant.',
      '404 not_found, with the same message as an unknown run, so the caller learns nothing.',
      '201, with the run unchanged.',
    ],
    correct: 2,
    explanation:
      'request_cancel returns False unless the stored tenant matches. The route then raises a 404 with "run is not in flight for this tenant", which does not show whether the run exists.',
    where: 'app/agent.py, Runtime.request_cancel; app/main.py, cancel_run',
  },
  {
    id: 'q-unlisted-tool',
    question: 'The model asks for a tool that is not in the agent\'s tools list. What happens?',
    options: [
      'The runtime calls the tool, because the host provides it.',
      'The call is denied, run.tool_denied is recorded with reason not_allowed, and the run carries on.',
      'The run fails with model_error.',
      'The agent spec is changed to include the tool.',
    ],
    correct: 1,
    explanation:
      'Deny by default: _call_tool checks the spec\'s tool list, the host map and the enabled flag first. A denial is written as run.tool_denied and the loop continues. The model cannot widen its own tool list.',
    where: 'app/agent.py, Runtime._call_tool',
  },
  {
    id: 'q-idempotent',
    question: 'Why is it safe to retry an event append?',
    options: [
      'Each event has a random id, and duplicate ids are merged.',
      'The store ignores a second write with the same (run_id, seq).',
      'Events are kept only in memory, so a retry replaces them.',
      'The database returns a 500 error for the retry, and the run stops.',
    ],
    correct: 1,
    explanation:
      'PostgresStore.append_event uses ON CONFLICT (run_id, seq) DO NOTHING, and MemoryStore returns False when the key exists. A retry cannot create a second step.',
    where: 'app/store.py, PostgresStore.append_event and MemoryStore.append_event',
  },
  {
    id: 'q-tenant-header',
    question: 'Which request header carries the tenant for a run?',
    options: [
      'Authorization',
      'X-Tenant-Id',
      'The tenant_id field in the JSON body',
      'X-Permissions',
    ],
    correct: 1,
    explanation:
      'get_tenant reads the X-Tenant-Id header and returns 401 when it is missing. RunIn has only agent_name and task, so the body cannot set the tenant.',
    where: 'app/main.py, get_tenant and class RunIn',
  },
  {
    id: 'q-time-breach',
    question: 'A run takes longer than time_budget_s between two steps. Which stop reason and state result?',
    options: [
      'timeout, state cancelled',
      'completed, state succeeded',
      'model_error, state failed',
      'time_budget_exceeded, state failed',
    ],
    correct: 3,
    explanation:
      'The loop compares the elapsed clock with spec.time_budget_s. The breach uses BUDGET_STOP["time"], which is StopReason.TIME_BUDGET_EXCEEDED, and the run ends in RunState.FAILED.',
    where: 'app/agent.py, Runtime._execute, BUDGET_STOP',
  },
  {
    id: 'q-aws-offline',
    question: 'Which AWS adapter does the offline unit suite run?',
    options: [
      'DynamoDBEventStore',
      'CloudWatchMetrics',
      'BedrockModel',
      'None of them; the suite runs no AWS adapter.',
    ],
    correct: 3,
    explanation:
      'The README says no test calls AWS. The three adapters are used only when their settings are switched on, and test_offline.py checks that the default settings create no boto3 client.',
    where: 'README.md, "Not exercised"; tests/unit/test_offline.py',
  },
];
