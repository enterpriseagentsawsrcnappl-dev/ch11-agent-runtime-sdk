"""PRD FR1 (AgentSpec), FR2 (AgentResult with usage and stop reason), FR3 (typed budget stops), AC1."""

import pytest
from pydantic import ValidationError

from app.agent import AgentSpec, RunState, StopReason
from app.llm import ModelTurn
from tests.unit.doubles import ScriptedModel, FakeClock, answer_turn, tool_turn

from tests.unit.conftest import TENANT


def test_agent_spec_defaults_and_budgets():
    spec = AgentSpec(name="research-bot")
    assert spec.max_steps == 8
    assert spec.token_budget == 20000
    assert spec.time_budget_s == 30.0
    assert spec.tools == []


@pytest.mark.parametrize("bad", [
    {"name": "A"},                      # too short and uppercase
    {"name": "Bad Name"},               # spaces
    {"name": "ok-agent", "max_steps": 0},
    {"name": "ok-agent", "max_steps": 51},
    {"name": "ok-agent", "token_budget": 0},
    {"name": "ok-agent", "time_budget_s": 0},
    {"name": "ok-agent", "time_budget_s": 901},
    {"name": "ok-agent", "tools": ["a.b", "a.b"]},
    {"name": "ok-agent", "unknown_field": 1},
])
def test_agent_spec_rejects_invalid_values(bad):
    with pytest.raises(ValidationError):
        AgentSpec(**bad)


def test_ac1_step_budget_breach_stops_with_step_reason(runtime, spec, store):
    spec = spec.model_copy(update={"max_steps": 3})
    runtime.model = ScriptedModel([tool_turn()])          # never answers
    result = runtime.run(spec, "find a widget", tenant_id=TENANT, permissions=frozenset({"agent:run"}))
    assert result.state is RunState.FAILED
    assert result.stop_reason is StopReason.STEP_BUDGET_EXCEEDED
    assert result.steps == 3


def test_ac1_token_budget_breach_stops_with_token_reason(make_runtime, spec):
    rt = make_runtime(model=ScriptedModel([answer_turn(prompt=60, completion=50)]))
    result = rt.run(spec.model_copy(update={"token_budget": 100}), "q", tenant_id=TENANT)
    assert result.state is RunState.FAILED
    assert result.stop_reason is StopReason.TOKEN_BUDGET_EXCEEDED
    assert result.answer is None


def test_ac1_time_budget_breach_stops_with_time_reason(make_runtime, spec):
    clock = FakeClock(step=2.0)                           # every check advances the clock by 2 s
    rt = make_runtime(model=ScriptedModel([tool_turn()]), clk=clock)
    result = rt.run(spec.model_copy(update={"time_budget_s": 5.0, "max_steps": 50}), "q", tenant_id=TENANT)
    assert result.state is RunState.FAILED
    assert result.stop_reason is StopReason.TIME_BUDGET_EXCEEDED
    assert result.steps == 2


def test_ac1_token_usage_exactly_at_budget_is_allowed(make_runtime, spec):
    rt = make_runtime(model=ScriptedModel([answer_turn(prompt=60, completion=40)]))
    result = rt.run(spec.model_copy(update={"token_budget": 100}), "q", tenant_id=TENANT)
    assert result.state is RunState.SUCCEEDED
    assert result.stop_reason is StopReason.COMPLETED
    assert result.usage.total_tokens == 100


@pytest.mark.parametrize("budget", ["steps", "tokens", "time"])
def test_ac1_each_breach_writes_a_budget_event_with_the_limit(make_runtime, spec, budget):
    cases = {
        "steps": (spec.model_copy(update={"max_steps": 1}), ScriptedModel([tool_turn()]), FakeClock()),
        "tokens": (spec.model_copy(update={"token_budget": 5}),
                   ScriptedModel([ModelTurn(kind="answer", answer="x", prompt_tokens=9)]), FakeClock()),
        "time": (spec.model_copy(update={"time_budget_s": 1.0}), ScriptedModel([tool_turn()]), FakeClock(step=2.0)),
    }
    agent_spec, model, clock = cases[budget]
    rt = make_runtime(model=model, clk=clock)
    rt.run(agent_spec, "q", tenant_id=TENANT, run_id=f"run-{budget}")
    events = rt.store.list_events(TENANT, f"run-{budget}")
    breach = [e for e in events if e["event_type"] == "run.budget_exceeded"]
    assert len(breach) == 1 and breach[0]["data"]["budget"] == budget
    assert events[-1]["event_type"] == "run.failed"
