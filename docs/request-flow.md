# Request flow: one run from POST /v1/runs

This sequence follows one `POST /v1/runs` request. The route checks the tenant header and the `agent:run` permission, loads the registered agent spec, and runs the loop. Each step is one model turn; each tool call is checked against the agent's tool list and the tool's required permissions. The run stops at a terminal event: succeeded, failed (with a budget or model reason), or cancelled.

```mermaid
sequenceDiagram
  participant C as Caller through gateway
  participant API as app/main.py
  participant S as app/agent.py start_run
  participant R as Runtime loop
  participant M as app/llm.py ChatModel
  participant T as Host tool
  participant ES as app/store.py Store
  C->>API: POST /v1/runs with X-Tenant-Id and X-Permissions
  API->>S: start_run(tenant, permissions, agent, task)
  alt agent:run missing
    S-->>API: NotAllowed, 403
  else permitted
    S->>ES: get agent spec
    S->>R: run(spec, task)
    R->>ES: append run.started
    loop each step until a stop
      R->>R: cancel requested? budget left?
      R->>ES: append run.step
      R->>M: decide(task, observations, allowed tools)
      M-->>R: tool turn or answer turn with token counts
      alt answer
        R->>ES: append run.succeeded
      else tool turn
        R->>R: allowed and permitted?
        alt denied
          R->>ES: append run.tool_denied
        else allowed
          R->>T: call(store, args)
          T-->>R: result or error
          R->>ES: append run.tool_call and run.tool_result
        end
      end
    end
    R-->>S: RunResult with state and stop reason
    S-->>API: RunOut
  end
  API-->>C: 201 RunOut
```
