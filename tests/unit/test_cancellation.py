"""PRD FR4 (cancellation honoured between steps) and AC2."""

from app.agent import CancellationToken, RunState, StopReason
from app.tools import Tool, ToolSpec
from tests.unit.conftest import TENANT
from tests.unit.doubles import ScriptedModel, tool_turn


def test_ac2_cancel_during_a_step_takes_effect_before_the_next_step(make_runtime, spec):
    token = CancellationToken()

    def cancelling_lookup(store, args):
        token.cancel()                                   # the request arrives while step 1 is running
        return {"matches": []}

    tools = {"catalog.lookup": Tool(ToolSpec(name="catalog.lookup", version="1", risk="read_only",
                                             description="cancels the run"), cancelling_lookup)}
    model = ScriptedModel([tool_turn()])
    rt = make_runtime(model=model, tools=tools)

    result = rt.run(spec, "q", tenant_id=TENANT, cancel_token=token, run_id="run-cancel")

    assert result.state is RunState.CANCELLED
    assert result.stop_reason is StopReason.CANCELLED
    assert result.steps == 1 and model.calls == 1        # no second model turn after the cancel
    types = [e["event_type"] for e in rt.store.list_events(TENANT, "run-cancel")]
    assert types[-1] == "run.cancelled"
    assert "run.step" not in types[types.index("run.tool_result") + 1:]


def test_cancel_before_the_first_step_runs_no_step(make_runtime, spec):
    token = CancellationToken()
    token.cancel()
    model = ScriptedModel([tool_turn()])
    result = make_runtime(model=model).run(spec, "q", tenant_id=TENANT, cancel_token=token)
    assert result.stop_reason is StopReason.CANCELLED
    assert result.steps == 0 and model.calls == 0


def test_request_cancel_reaches_only_the_owning_tenant(make_runtime, spec, store):
    token = CancellationToken()
    seen = {}

    def lookup_that_asks_for_cancel(store_, args):
        seen["tenant_hit"] = rt.request_cancel("run-x", "other-tenant")   # wrong tenant: refused
        seen["owner_hit"] = rt.request_cancel("run-x", TENANT)           # owner: accepted
        return {"matches": []}

    from app.tools import build_tools
    tools = build_tools()
    tools["catalog.lookup"] = Tool(tools["catalog.lookup"].spec, lookup_that_asks_for_cancel)
    rt = make_runtime(model=ScriptedModel([tool_turn()]), tools=tools)
    result = rt.run(spec, "q", tenant_id=TENANT, run_id="run-x", cancel_token=token)

    assert seen == {"tenant_hit": False, "owner_hit": True}
    assert result.stop_reason is StopReason.CANCELLED


def test_request_cancel_for_unknown_run_is_false(runtime):
    assert runtime.request_cancel("no-such-run", TENANT) is False


def test_cancelled_run_counts_a_metric(make_runtime, spec, metrics):
    token = CancellationToken()
    token.cancel()
    make_runtime(model=ScriptedModel([tool_turn()])).run(spec, "q", tenant_id=TENANT, cancel_token=token)
    names = [name for name, _ in metrics.points]
    assert "CancellationHonoured" in names
