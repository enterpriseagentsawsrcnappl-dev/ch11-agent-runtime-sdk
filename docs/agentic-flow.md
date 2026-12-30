# Agentic flow: the runtime loop

Each pass through the loop is one step. Before a step starts, the runtime checks cancellation and the time and step budgets. After the model answers, it checks the token budget. A stop is always typed: a budget reason, cancelled, or a model error. There is no approval gate in this chapter, so the loop is plain code and LangGraph is not used.

```mermaid
flowchart TD
  Start["Run starts, run.started appended"] --> Cancel{"Cancellation requested?"}
  Cancel -- yes --> Cancelled["run.cancelled, reason cancelled"]
  Cancel -- no --> Time{"Elapsed above time budget?"}
  Time -- yes --> TimeOut["run.budget_exceeded then run.failed, reason time_budget_exceeded"]
  Time -- no --> Steps{"Steps used at max_steps?"}
  Steps -- yes --> StepOut["run.budget_exceeded then run.failed, reason step_budget_exceeded"]
  Steps -- no --> Step["run.step appended, model decides"]
  Step --> ModelOK{"Model returned a turn?"}
  ModelOK -- no --> ModelErr["run.failed, reason model_error"]
  ModelOK -- yes --> Tokens{"Total tokens above token budget?"}
  Tokens -- yes --> TokOut["run.budget_exceeded then run.failed, reason token_budget_exceeded"]
  Tokens -- no --> Kind{"Answer or tool turn?"}
  Kind -- answer --> Done["run.succeeded, reason completed"]
  Kind -- tool --> Allowed{"Tool listed for agent and permission held?"}
  Allowed -- no --> Denied["run.tool_denied, observation records the denial"]
  Allowed -- yes --> Call["run.tool_call, tool runs, run.tool_result"]
  Denied --> Cancel
  Call --> Cancel
```

Notes: the cancellation check runs before every step, so a request made during a step stops the run before the next model turn. The time budget is checked between steps, not inside a model call, so a single slow call can overrun it; the README lists this under "Not exercised".
