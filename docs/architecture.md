# Architecture: agent runtime with budgets and cancellation

The runtime in `app/agent.py` runs one registered agent. The REST routes in `app/main.py` and the MCP server in `app/mcp_server.py` both call the same service functions (`start_run`, `replay_run`, `register_agent`). The host supplies the tools (`app/tools.py` holds test doubles only). Records and the run event trail go through the `Store` in `app/store.py`, and the model goes through the `ChatModel` in `app/llm.py`. AWS adapters (DynamoDB event store, CloudWatch metrics, Bedrock model) are used only when their settings are switched on.

```mermaid
flowchart LR
  Gateway["Gateway sets X-Tenant-Id and X-Permissions"] --> API["app/main.py FastAPI routes"]
  MCPHost["MCP host sets tenant and permissions"] --> MCP["app/mcp_server.py FastMCP tools"]
  API --> Svc["app/agent.py start_run, replay_run, register_agent"]
  MCP --> Svc
  Svc --> RT["Runtime loop in app/agent.py"]
  RT --> Model["app/llm.py ChatModel, OfflineModel default"]
  RT --> Tools["Host tools, app/tools.py doubles"]
  RT --> Store["app/store.py Store"]
  RT --> Metrics["Metrics, NullMetrics or CloudWatch"]
  Store --> Mem["MemoryStore, tests"]
  Store --> PG["PostgresStore, compose stack"]
  Store --> DDB["DynamoDBEventStore, AWS adapter"]
```

Short description: the routes and MCP tools are thin; the loop in `Runtime._execute` owns budgets, cancellation and the event trail. The store holds agent specs and one ordered trail per run, keyed by tenant and run.
