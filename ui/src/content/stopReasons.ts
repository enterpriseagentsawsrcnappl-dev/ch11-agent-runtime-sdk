// Stop reasons and the state and terminal event each one produces. Copied from the README table and
// checked against app/agent.py (_finish, _budget_stop, BUDGET_STOP, TERMINAL_EVENTS).

export interface StopReasonInfo {
  reason: string;
  state: 'succeeded' | 'failed' | 'cancelled';
  event: string;
  meaning: string;
}

export const STOP_REASONS: StopReasonInfo[] = [
  { reason: 'completed', state: 'succeeded', event: 'run.succeeded', meaning: 'The model answered within every budget.' },
  { reason: 'step_budget_exceeded', state: 'failed', event: 'run.failed (after run.budget_exceeded)', meaning: 'max_steps model turns were used before an answer.' },
  { reason: 'token_budget_exceeded', state: 'failed', event: 'run.failed (after run.budget_exceeded)', meaning: 'Prompt plus completion tokens went above token_budget.' },
  { reason: 'time_budget_exceeded', state: 'failed', event: 'run.failed (after run.budget_exceeded)', meaning: 'Elapsed time went above time_budget_s, checked between steps.' },
  { reason: 'cancelled', state: 'cancelled', event: 'run.cancelled', meaning: 'A cancel request was seen before the next step.' },
  { reason: 'model_error', state: 'failed', event: 'run.failed', meaning: 'The model raised an error. Recorded as a failure, never as success.' },
];
