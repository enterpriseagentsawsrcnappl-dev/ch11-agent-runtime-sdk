"""MCP server exposing the runtime (Model Context Protocol, official Python SDK / FastMCP).

Run over stdio for an MCP client:  python -m app.mcp_server
The tenant and permissions are set by the host that calls the server, never by the model. Each tool
calls the same service functions in app/agent.py as the REST routes do.
"""

from __future__ import annotations

from typing import Any

from mcp.server.fastmcp import FastMCP

from app.agent import (
    Runtime,
    build_metrics,
    describe_tools,
    list_agents,
    replay_run,
    start_run,
)
from app.config import get_settings
from app.llm import build_model
from app.seed import seed
from app.store import build_store
from app.tools import build_tools

mcp = FastMCP("agent-runtime")
_runtime: Runtime | None = None


def bind_runtime(runtime: Runtime) -> None:
    global _runtime
    _runtime = runtime


def _rt() -> Runtime:
    global _runtime
    if _runtime is None:
        settings = get_settings()
        store = build_store(settings)
        seed(store)
        bind_runtime(Runtime(store, build_model(settings), build_tools(), metrics=build_metrics(settings)))
    assert _runtime is not None
    return _runtime


@mcp.tool(name="tool.list")
def tool_list() -> list[dict[str, Any]]:
    """Tools the host provides, with risk level and required permissions."""
    return describe_tools(_rt().tools)


@mcp.tool(name="agent.list")
def agent_list() -> list[dict[str, Any]]:
    """Registered agent specs."""
    return [a.model_dump() for a in list_agents(_rt().store)]


@mcp.tool(name="agent.run")
def agent_run(tenant_id: str, permissions: list[str], agent_name: str, task: str) -> dict[str, Any]:
    """Run a registered agent under its budgets. Needs the agent:run permission."""
    result = start_run(_rt(), tenant_id=tenant_id, permissions=frozenset(permissions),
                       agent_name=agent_name, task=task)
    return result.as_dict()


@mcp.tool(name="run.events")
def run_events(tenant_id: str, permissions: list[str], run_id: str, after: int = 0) -> list[dict[str, Any]]:
    """Replay a run's ordered event trail. Needs the run:read permission."""
    return replay_run(_rt(), tenant_id=tenant_id, permissions=frozenset(permissions), run_id=run_id, after=after)


if __name__ == "__main__":
    mcp.run()
