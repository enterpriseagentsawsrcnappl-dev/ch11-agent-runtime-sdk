import asyncio

import pytest

from app import mcp_server
from app.agent import NotAllowed, Runtime
from app.llm import OfflineModel
from app.seed import seed
from app.store import MemoryStore
from app.tools import build_tools


@pytest.fixture(autouse=True)
def bound_runtime():
    store = MemoryStore()
    seed(store)
    runtime = Runtime(store, OfflineModel(), build_tools())
    mcp_server.bind_runtime(runtime)
    return runtime


def test_mcp_server_exposes_the_four_runtime_tools():
    tools = asyncio.run(mcp_server.mcp.list_tools())
    assert {t.name for t in tools} == {"tool.list", "agent.list", "agent.run", "run.events"}


def test_mcp_tool_call_lists_tools_over_the_protocol():
    result = str(asyncio.run(mcp_server.mcp.call_tool("tool.list", {})))
    assert "catalog.lookup" in result and "notes.write" in result


def test_mcp_agent_run_then_replay_uses_the_same_runtime():
    run = mcp_server.agent_run("tenant-demo", ["agent:run"], "catalog-helper", "example widget")
    assert run["state"] == "succeeded" and "Example Widget" in run["answer"]
    events = mcp_server.run_events("tenant-demo", ["run:read"], run["run_id"])
    assert events[0]["event_type"] == "run.started" and events[-1]["event_type"] == "run.succeeded"


def test_mcp_run_events_needs_run_read():
    run = mcp_server.agent_run("tenant-demo", ["agent:run"], "catalog-helper", "example widget")
    with pytest.raises(NotAllowed):
        mcp_server.run_events("tenant-demo", [], run["run_id"])
