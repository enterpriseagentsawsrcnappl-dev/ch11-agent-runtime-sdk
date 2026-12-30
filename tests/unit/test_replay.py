"""PRD FR5 (every step appended in order) and AC3 (replay reproduces the step order)."""

from app.agent import Runtime, RunState, replay_run, step_trail
from app.llm import OfflineModel
from app.tools import build_tools
from tests.unit.conftest import TENANT
from tests.unit.doubles import ScriptedModel, answer_turn, tool_turn

RUN_READ = frozenset({"run:read"})
TWO_TOOL_TRAIL = [
    (1, "run.step"), (1, "run.tool_call"), (1, "run.tool_result"),
    (2, "run.step"), (2, "run.tool_call"), (2, "run.tool_result"),
    (3, "run.step"),
]


def _two_tool_run(make_runtime, spec, run_id):
    model = ScriptedModel([tool_turn(query="widget"), tool_turn(query="gadget"), answer_turn("done")])
    rt = make_runtime(model=model)
    rt.run(spec.model_copy(update={"max_steps": 5}), "find items", tenant_id=TENANT, run_id=run_id)
    return rt


def test_ac3_replay_reproduces_the_same_step_order(make_runtime, spec):
    rt = _two_tool_run(make_runtime, spec, "run-replay")
    stored = rt.store.list_events(TENANT, "run-replay", limit=500)
    assert step_trail(stored) == TWO_TOOL_TRAIL

    # A fresh runtime over the same store (a process restart) replays the same trail.
    restarted = Runtime(rt.store, OfflineModel(), build_tools())
    replayed = replay_run(restarted, tenant_id=TENANT, permissions=RUN_READ, run_id="run-replay")
    assert step_trail(replayed) == TWO_TOOL_TRAIL


def test_ac3_steps_are_numbered_in_order_with_no_gaps(make_runtime, spec):
    rt = _two_tool_run(make_runtime, spec, "run-order")
    events = rt.store.list_events(TENANT, "run-order", limit=500)
    assert [e["seq"] for e in events] == list(range(1, len(events) + 1))
    steps = [e["data"]["step"] for e in events if e["event_type"] == "run.step"]
    assert steps == [1, 2, 3]
    assert events[0]["event_type"] == "run.started"
    assert events[-1]["event_type"] == "run.succeeded"


def test_trail_is_readable_in_pages_with_the_after_cursor(make_runtime, spec):
    rt = _two_tool_run(make_runtime, spec, "run-pages")
    first = rt.store.list_events(TENANT, "run-pages", after=0, limit=3)
    rest = rt.store.list_events(TENANT, "run-pages", after=first[-1]["seq"], limit=500)
    total = rt.store.list_events(TENANT, "run-pages", limit=500)
    assert [e["seq"] for e in first + rest] == [e["seq"] for e in total]


def test_trail_is_isolated_by_tenant(make_runtime, spec):
    rt = _two_tool_run(make_runtime, spec, "run-tenant")
    assert rt.store.list_events("other-tenant", "run-tenant") == []


def test_duplicate_event_append_is_ignored(make_runtime, spec):
    rt = _two_tool_run(make_runtime, spec, "run-idem")
    first = rt.store.list_events(TENANT, "run-idem", limit=1)[0]
    before = len(rt.store.list_events(TENANT, "run-idem", limit=500))
    assert rt.store.append_event(dict(first)) is False      # same (run_id, seq): a retry writes nothing
    assert len(rt.store.list_events(TENANT, "run-idem", limit=500)) == before


def test_terminal_state_matches_terminal_event(make_runtime, spec):
    rt = _two_tool_run(make_runtime, spec, "run-state")
    events = rt.store.list_events(TENANT, "run-state", limit=500)
    assert events[-1]["event_type"] == f"run.{RunState.SUCCEEDED.value}"
