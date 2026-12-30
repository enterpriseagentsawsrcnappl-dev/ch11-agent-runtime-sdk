"""Deny by default for tools, failures reported not hidden, masking in events and metrics."""

from app.agent import RunState, StopReason
from app.llm import ModelTurn
from app.tools import Tool, ToolError, ToolSpec, build_tools
from tests.unit.conftest import TENANT
from tests.unit.doubles import FailingModel, ScriptedModel, answer_turn, tool_turn


def _events(rt, run_id):
    return rt.store.list_events(TENANT, run_id, limit=500)


def test_tool_not_listed_by_the_agent_is_denied_and_the_run_continues(make_runtime, spec):
    model = ScriptedModel([tool_turn(tool="notes.write"), answer_turn("ok")])
    rt = make_runtime(model=model)
    result = rt.run(spec, "q", tenant_id=TENANT, permissions=frozenset({"notes:write"}), run_id="run-deny")
    denied = [e for e in _events(rt, "run-deny") if e["event_type"] == "run.tool_denied"]
    assert denied and denied[0]["data"]["reason"] == "not_allowed"
    assert result.state is RunState.SUCCEEDED


def test_listed_tool_without_its_permission_is_denied(make_runtime, spec):
    spec = spec.model_copy(update={"tools": ["notes.write"]})
    rt = make_runtime(model=ScriptedModel([tool_turn(tool="notes.write"), answer_turn()]))
    rt.run(spec, "q", tenant_id=TENANT, permissions=frozenset(), run_id="run-perm")
    denied = [e for e in _events(rt, "run-perm") if e["event_type"] == "run.tool_denied"]
    assert denied[0]["data"] == {"step": 1, "tool": "notes.write", "reason": "missing_permission",
                                 "missing": ["notes:write"]}


def test_listed_tool_with_its_permission_runs_and_writes_a_masked_note(make_runtime, spec):
    spec = spec.model_copy(update={"tools": ["notes.write"]})
    rt = make_runtime(model=ScriptedModel([
        ModelTurn(kind="tool", tool="notes.write", args={"text": "call +447700900123 about ACC-123456"}),
        answer_turn(),
    ]))
    result = rt.run(spec, "q", tenant_id=TENANT, permissions=frozenset({"notes:write"}), run_id="run-note")
    assert result.state is RunState.SUCCEEDED
    notes = rt.store.list_records("note")
    assert len(notes) == 1
    assert "+447700900123" not in notes[0]["text"] and "123456" not in notes[0]["text"]


def test_a_failing_tool_is_recorded_and_the_run_carries_on(make_runtime, spec):
    def broken(store, args):
        raise ToolError("catalog is offline")

    tools = {"catalog.lookup": Tool(ToolSpec(name="catalog.lookup", version="1", risk="read_only",
                                             description="broken"), broken)}
    rt = make_runtime(model=ScriptedModel([tool_turn(), answer_turn("sorry")]), tools=tools)
    result = rt.run(spec, "q", tenant_id=TENANT, run_id="run-toolerr")
    results = [e for e in _events(rt, "run-toolerr") if e["event_type"] == "run.tool_result"]
    assert results[0]["data"]["status"] == "error"
    assert "catalog is offline" in results[0]["data"]["message"]
    assert result.state is RunState.SUCCEEDED


def test_an_unexpected_tool_exception_is_an_error_not_a_success(make_runtime, spec):
    def crash(store, args):
        raise KeyError("boom")

    tools = {"catalog.lookup": Tool(ToolSpec(name="catalog.lookup", version="1", risk="read_only",
                                             description="crash"), crash)}
    rt = make_runtime(model=ScriptedModel([tool_turn(), answer_turn()]), tools=tools)
    rt.run(spec, "q", tenant_id=TENANT, run_id="run-crash")
    result_event = [e for e in _events(rt, "run-crash") if e["event_type"] == "run.tool_result"][0]
    assert result_event["data"]["status"] == "error" and "KeyError" in result_event["data"]["message"]


def test_model_failure_is_a_failed_run_with_model_error(make_runtime, spec):
    rt = make_runtime(model=FailingModel())
    result = rt.run(spec, "q", tenant_id=TENANT, run_id="run-model")
    assert result.state is RunState.FAILED
    assert result.stop_reason is StopReason.MODEL_ERROR
    last = _events(rt, "run-model")[-1]
    assert last["event_type"] == "run.failed" and "ConnectionError" in last["data"]["error"]


def test_answer_is_masked_in_the_result_and_the_trail(make_runtime, spec):
    rt = make_runtime(model=ScriptedModel([answer_turn("card 4111 1111 1111 1111 and mail ana@example.com")]))
    result = rt.run(spec, "q", tenant_id=TENANT, run_id="run-mask")
    assert "4111 1111 1111 1111" not in result.answer
    assert "ana@example.com" not in result.answer
    final = _events(rt, "run-mask")[-1]
    assert "4111 1111 1111 1111" not in final["data"]["answer"]
    assert "ana@example.com" not in final["data"]["answer"]


def test_metrics_carry_agent_and_reason_but_no_personal_data(make_runtime, spec, metrics):
    rt = make_runtime(model=ScriptedModel([answer_turn()]))
    rt.run(spec.model_copy(update={"name": "catalog-helper"}), "ana@example.com asks", tenant_id=TENANT)
    names = {name for name, _ in metrics.points}
    assert "RunStopped" in names
    for _, dims in metrics.points:
        assert set(dims) <= {"AgentName", "StopReason", "Budget"}
        assert "@" not in " ".join(dims.values())


def test_run_started_event_records_budgets_and_model(make_runtime, spec):
    rt = make_runtime(model=ScriptedModel([answer_turn()]))
    rt.run(spec, "q", tenant_id=TENANT, run_id="run-start")
    started = _events(rt, "run-start")[0]
    assert started["event_type"] == "run.started"
    assert started["data"]["max_steps"] == 4 and started["data"]["token_budget"] == 2000
    assert started["data"]["model"] == "scripted"


def test_default_tool_set_has_read_only_and_write_doubles():
    tools = build_tools()
    assert tools["catalog.lookup"].spec.risk == "read_only"
    assert tools["notes.write"].spec.risk == "internal_write"
    assert tools["notes.write"].spec.required_permissions == ("notes:write",)
