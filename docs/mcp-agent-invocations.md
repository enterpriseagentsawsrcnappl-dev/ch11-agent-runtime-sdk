# MCP and REST invocations of the runtime

The MCP server (`app/mcp_server.py`, FastMCP) and the REST routes call the same service functions. The host that calls either one sets the tenant and permissions; the model never does. The MCP server has four tools: `tool.list`, `agent.list`, `agent.run` and `run.events`.

```mermaid
sequenceDiagram
  participant H as MCP host
  participant MCP as app/mcp_server.py
  participant SVC as app/agent.py service functions
  participant RT as Runtime
  H->>MCP: agent.run(tenant_id, permissions, agent_name, task)
  MCP->>SVC: start_run(...)
  SVC->>SVC: check agent:run, load spec
  SVC->>RT: run(spec, task)
  RT-->>SVC: RunResult
  SVC-->>MCP: dict with run_id, state, stop_reason
  MCP-->>H: result
  H->>MCP: run.events(tenant_id, permissions, run_id, after)
  MCP->>SVC: replay_run(...)
  SVC-->>MCP: ordered events
  MCP-->>H: events
```
