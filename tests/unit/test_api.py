import pytest
from fastapi.testclient import TestClient

from app import main, mcp_server
from app.agent import Runtime
from app.llm import OfflineModel
from app.seed import seed
from app.store import MemoryStore
from app.tools import build_tools

ALL = "agent:run,run:read,agent:define"
H = {"X-Tenant-Id": "tenant-demo", "X-Permissions": ALL}


@pytest.fixture
def client():
    store = MemoryStore()
    seed(store)
    runtime = Runtime(store, OfflineModel(), build_tools())
    main._state.update(store=store, runtime=runtime)
    mcp_server.bind_runtime(runtime)
    return TestClient(main.app)


def _run(client, agent="catalog-helper", task="find the example widget", headers=H):
    return client.post("/v1/runs", json={"agent_name": agent, "task": task}, headers=headers)


def test_health_endpoints(client):
    assert client.get("/health/live").json() == {"status": "ok"}
    assert client.get("/health/ready").json()["store"] == "memory"


def test_missing_tenant_header_is_unauthenticated(client):
    r = _run(client, headers={"X-Permissions": ALL})
    assert r.status_code == 401 and r.json()["code"] == "unauthenticated"


def test_list_tools_shows_risk_and_permissions(client):
    body = client.get("/v1/tools").json()
    by_name = {t["name"]: t for t in body}
    assert by_name["catalog.lookup"]["risk"] == "read_only"
    assert by_name["notes.write"]["required_permissions"] == ["notes:write"]


def test_list_agent_specs_includes_the_seeded_agent(client):
    names = [a["name"] for a in client.get("/v1/agent-specs").json()]
    assert "catalog-helper" in names


def test_register_agent_needs_agent_define(client):
    body = {"name": "new-helper", "tools": ["catalog.lookup"]}
    r = client.post("/v1/agent-specs", json=body, headers={"X-Tenant-Id": "t", "X-Permissions": "agent:run"})
    assert r.status_code == 403 and r.json()["code"] == "forbidden"


def test_register_agent_then_duplicate_is_a_conflict(client):
    body = {"name": "new-helper", "tools": ["catalog.lookup"], "max_steps": 2}
    created = client.post("/v1/agent-specs", json=body, headers=H)
    assert created.status_code == 201 and created.json()["max_steps"] == 2
    assert client.post("/v1/agent-specs", json=body, headers=H).status_code == 409


def test_register_agent_with_unknown_tool_is_rejected(client):
    r = client.post("/v1/agent-specs", json={"name": "bad-helper", "tools": ["shell.exec"]}, headers=H)
    assert r.status_code == 422 and r.json()["code"] == "unknown_tool"
    assert "shell.exec" in r.json()["message"]


def test_register_agent_validation_uses_the_error_envelope(client):
    r = client.post("/v1/agent-specs", json={"name": "x", "max_steps": 0}, headers=H)
    assert r.status_code == 422
    body = r.json()
    assert body["code"] == "validation_error" and "name" in body["message"]


def test_create_run_returns_the_outcome_and_usage(client):
    r = _run(client)
    assert r.status_code == 201
    body = r.json()
    assert body["state"] == "succeeded" and body["stop_reason"] == "completed"
    assert "Example Widget" in body["answer"]
    assert body["usage"]["tool_calls"] == 1 and body["steps"] == 2


def test_create_run_needs_agent_run(client):
    r = _run(client, headers={"X-Tenant-Id": "t", "X-Permissions": "run:read"})
    assert r.status_code == 403


def test_create_run_for_unknown_agent_is_not_found(client):
    r = _run(client, agent="no-such-agent")
    assert r.status_code == 404 and r.json()["code"] == "not_found"


def test_create_run_rejects_an_empty_task(client):
    r = client.post("/v1/runs", json={"agent_name": "catalog-helper", "task": ""}, headers=H)
    assert r.status_code == 422 and r.json()["code"] == "validation_error"


def test_events_replay_in_order_with_cursor(client):
    run_id = _run(client).json()["run_id"]
    events = client.get(f"/v1/runs/{run_id}/events", headers=H).json()
    assert [e["seq"] for e in events] == list(range(1, len(events) + 1))
    assert events[0]["event_type"] == "run.started"
    assert events[-1]["event_type"] == "run.succeeded"
    tail = client.get(f"/v1/runs/{run_id}/events", params={"after": 3}, headers=H).json()
    assert [e["seq"] for e in tail] == [e["seq"] for e in events if e["seq"] > 3]


def test_events_for_unknown_run_or_without_read_permission(client):
    run_id = _run(client).json()["run_id"]
    assert client.get("/v1/runs/no-such-run/events", headers=H).status_code == 404
    denied = client.get(f"/v1/runs/{run_id}/events", headers={"X-Tenant-Id": "tenant-demo", "X-Permissions": ""})
    assert denied.status_code == 403


def test_events_are_not_visible_to_another_tenant(client):
    run_id = _run(client).json()["run_id"]
    other = {"X-Tenant-Id": "other-tenant", "X-Permissions": "run:read"}
    assert client.get(f"/v1/runs/{run_id}/events", headers=other).status_code == 404


def test_events_limit_out_of_range_is_rejected(client):
    r = client.get("/v1/runs/x/events", params={"limit": 0}, headers=H)
    assert r.status_code == 422


def test_cancel_unknown_run_is_not_found(client):
    r = client.post("/v1/runs/no-such-run/cancel", headers=H)
    assert r.status_code == 404 and r.json()["code"] == "not_found"


def test_openapi_documents_every_route_with_summary_and_tags(client):
    spec = client.get("/openapi.json").json()
    expected = {"/v1/tools", "/v1/agent-specs", "/v1/runs", "/v1/runs/{run_id}/cancel", "/v1/runs/{run_id}/events"}
    assert expected <= set(spec["paths"])
    for path, methods in spec["paths"].items():
        if path.startswith("/health"):
            continue
        for op in methods.values():
            assert op.get("summary") and op.get("tags"), path


def test_docs_page_is_served(client):
    assert client.get("/docs").status_code == 200
