"""The agent runtime: runs one AgentSpec under step, token and time budgets, with cancellation.

A run is a plain loop (no approval gate, so no LangGraph). Each step is one model turn. Every step, tool
call, budget breach and the terminal state is appended to the run's event trail in order, so a stored run
can be replayed. The runtime holds no tools: the host passes them in (app/tools.py has test doubles).

Permissions come from the host's gateway headers or MCP caller, never from the model. Deny by default.
"""

from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import Enum
from typing import TYPE_CHECKING, Any, Callable, Protocol

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.llm import ChatModel
from app.store import Store
from app.tools import Tool, mask_data, mask_sensitive

if TYPE_CHECKING:
    from app.config import Settings

AGENT_NAME_PATTERN = r"^[a-z][a-z0-9-]{2,39}$"


class AgentSpec(BaseModel):
    """What an agent is: its name, the tools it may use, and its budgets."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    name: str = Field(pattern=AGENT_NAME_PATTERN, examples=["catalog-helper"])
    description: str = Field(default="", max_length=300)
    tools: list[str] = Field(default_factory=list, max_length=20, description="Tool names this agent may call.")
    max_steps: int = Field(default=8, ge=1, le=50, description="Model turns allowed in one run.")
    token_budget: int = Field(default=20000, ge=1, le=500000, description="Prompt plus completion tokens.")
    time_budget_s: float = Field(default=30.0, gt=0, le=900, description="Wall-clock seconds for one run.")

    @field_validator("tools")
    @classmethod
    def _unique_tools(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("tools must be unique")
        return value


class RunState(str, Enum):
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    CANCELLED = "cancelled"


class StopReason(str, Enum):
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    STEP_BUDGET_EXCEEDED = "step_budget_exceeded"
    TOKEN_BUDGET_EXCEEDED = "token_budget_exceeded"
    TIME_BUDGET_EXCEEDED = "time_budget_exceeded"
    MODEL_ERROR = "model_error"


TERMINAL_EVENTS = {
    RunState.SUCCEEDED: "run.succeeded",
    RunState.FAILED: "run.failed",
    RunState.CANCELLED: "run.cancelled",
}
BUDGET_STOP = {
    "steps": StopReason.STEP_BUDGET_EXCEEDED,
    "tokens": StopReason.TOKEN_BUDGET_EXCEEDED,
    "time": StopReason.TIME_BUDGET_EXCEEDED,
}


class NotAllowed(Exception):
    """The caller lacks the permission for this action."""


class NotFound(Exception):
    """The agent or run does not exist for this tenant."""


class Conflict(Exception):
    """The agent name is already registered."""


class UnknownTool(ValueError):
    """The agent names a tool the host does not provide."""


@dataclass
class Usage:
    model_calls: int = 0
    tool_calls: int = 0
    prompt_tokens: int = 0
    completion_tokens: int = 0

    @property
    def total_tokens(self) -> int:
        return self.prompt_tokens + self.completion_tokens

    def as_dict(self) -> dict[str, Any]:
        return {
            "model_calls": self.model_calls,
            "tool_calls": self.tool_calls,
            "prompt_tokens": self.prompt_tokens,
            "completion_tokens": self.completion_tokens,
            "total_tokens": self.total_tokens,
        }


class CancellationToken:
    """Set from another request or thread; the run checks it before every step."""

    def __init__(self) -> None:
        self._event = threading.Event()

    def cancel(self) -> None:
        self._event.set()

    @property
    def is_cancelled(self) -> bool:
        return self._event.is_set()


class Metrics(Protocol):
    def count(self, name: str, dimensions: dict[str, str]) -> None: ...


class NullMetrics:
    def count(self, name: str, dimensions: dict[str, str]) -> None:
        return None


class RecordingMetrics:
    """Keeps the metric points in memory (tests)."""

    def __init__(self) -> None:
        self.points: list[tuple[str, dict[str, str]]] = []

    def count(self, name: str, dimensions: dict[str, str]) -> None:
        self.points.append((name, dict(dimensions)))


class CloudWatchMetrics:
    """Budget and cancellation counters in Amazon CloudWatch. Not exercised offline."""

    def __init__(self, region: str) -> None:
        import boto3

        self._client = boto3.client("cloudwatch", region_name=region)

    def count(self, name: str, dimensions: dict[str, str]) -> None:
        self._client.put_metric_data(
            Namespace="AgentRuntime",
            MetricData=[{
                "MetricName": name,
                "Dimensions": [{"Name": k, "Value": v} for k, v in dimensions.items()],
                "Value": 1,
                "Unit": "Count",
            }],
        )


@dataclass(frozen=True)
class RunResult:
    run_id: str
    tenant_id: str
    agent: str
    state: RunState
    stop_reason: StopReason
    answer: str | None
    steps: int
    usage: Usage

    def as_dict(self) -> dict[str, Any]:
        return {
            "run_id": self.run_id,
            "agent": self.agent,
            "state": self.state.value,
            "stop_reason": self.stop_reason.value,
            "answer": self.answer,
            "steps": self.steps,
            "usage": self.usage.as_dict(),
        }


class _EventLog:
    """Appends one run's events with a per-run sequence number (1, 2, 3, ...)."""

    def __init__(self, store: Store, run_id: str, tenant_id: str, trace_id: str) -> None:
        self._store = store
        self.run_id = run_id
        self.tenant_id = tenant_id
        self.trace_id = trace_id
        self._seq = 0

    def emit(self, event_type: str, data: dict[str, Any]) -> None:
        self._seq += 1
        self._store.append_event({
            "run_id": self.run_id,
            "tenant_id": self.tenant_id,
            "seq": self._seq,
            "event_id": str(uuid.uuid4()),
            "event_type": event_type,
            "trace_id": self.trace_id,
            "occurred_at": datetime.now(UTC).isoformat(),
            "data": mask_data(data),
        })


class Runtime:
    def __init__(
        self,
        store: Store,
        model: ChatModel,
        tools: dict[str, Tool],
        metrics: Metrics | None = None,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.store = store
        self.model = model
        self.tools = tools
        self.metrics: Metrics = metrics or NullMetrics()
        self._clock = clock
        self._inflight: dict[str, tuple[str, CancellationToken]] = {}
        self._lock = threading.Lock()

    def run(
        self,
        spec: AgentSpec,
        task: str,
        *,
        tenant_id: str,
        permissions: frozenset[str] = frozenset(),
        run_id: str | None = None,
        cancel_token: CancellationToken | None = None,
    ) -> RunResult:
        run_id = run_id or uuid.uuid4().hex
        token = cancel_token or CancellationToken()
        with self._lock:
            if run_id in self._inflight:
                raise ValueError(f"run {run_id} is already in flight")
            self._inflight[run_id] = (tenant_id, token)
        try:
            return self._execute(spec, task, tenant_id, permissions, run_id, token)
        finally:
            with self._lock:
                self._inflight.pop(run_id, None)

    def request_cancel(self, run_id: str, tenant_id: str) -> bool:
        """Ask an in-flight run to stop before its next step. False if no such run for this tenant."""
        with self._lock:
            entry = self._inflight.get(run_id)
        if entry is None or entry[0] != tenant_id:
            return False
        entry[1].cancel()
        return True

    def _execute(
        self,
        spec: AgentSpec,
        task: str,
        tenant_id: str,
        permissions: frozenset[str],
        run_id: str,
        token: CancellationToken,
    ) -> RunResult:
        log = _EventLog(self.store, run_id, tenant_id, uuid.uuid4().hex)
        usage = Usage()
        observations: list[dict[str, Any]] = []
        allowed = tuple(t for t in spec.tools if t in self.tools)
        started = self._clock()
        steps = 0
        log.emit("run.started", {
            "agent": spec.name,
            "model": self.model.name,
            "max_steps": spec.max_steps,
            "token_budget": spec.token_budget,
            "time_budget_s": spec.time_budget_s,
        })
        while True:
            if token.is_cancelled:
                return self._finish(log, spec, RunState.CANCELLED, StopReason.CANCELLED, None, steps, usage)
            elapsed = self._clock() - started
            if elapsed > spec.time_budget_s:
                return self._budget_stop(log, spec, "time", spec.time_budget_s, round(elapsed, 3), steps, usage)
            if steps >= spec.max_steps:
                return self._budget_stop(log, spec, "steps", spec.max_steps, steps, steps, usage)

            steps += 1
            log.emit("run.step", {"step": steps})
            try:
                turn = self.model.decide(task, observations, allowed)
            except Exception as exc:  # any model failure is a failed run, never a success
                return self._finish(log, spec, RunState.FAILED, StopReason.MODEL_ERROR, None, steps, usage,
                                    error=f"{type(exc).__name__}: {exc}")
            usage.model_calls += 1
            usage.prompt_tokens += turn.prompt_tokens
            usage.completion_tokens += turn.completion_tokens
            if usage.total_tokens > spec.token_budget:
                return self._budget_stop(log, spec, "tokens", spec.token_budget, usage.total_tokens, steps, usage)
            if turn.kind == "answer":
                return self._finish(log, spec, RunState.SUCCEEDED, StopReason.COMPLETED, turn.answer or "", steps, usage)
            observations.append(self._call_tool(log, spec, turn.tool or "", turn.args, permissions, steps, usage))

    def _call_tool(
        self,
        log: _EventLog,
        spec: AgentSpec,
        name: str,
        args: dict[str, Any],
        permissions: frozenset[str],
        step: int,
        usage: Usage,
    ) -> dict[str, Any]:
        tool = self.tools.get(name)
        if name not in spec.tools or tool is None or not tool.spec.enabled:
            log.emit("run.tool_denied", {"step": step, "tool": name, "reason": "not_allowed"})
            return {"tool": name, "error": "tool is not allowed for this agent"}
        missing = [p for p in tool.spec.required_permissions if p not in permissions]
        if missing:
            log.emit("run.tool_denied", {"step": step, "tool": name, "reason": "missing_permission", "missing": missing})
            return {"tool": name, "error": "missing permission"}
        log.emit("run.tool_call", {"step": step, "tool": name, "risk": tool.spec.risk, "args": args})
        usage.tool_calls += 1
        try:
            result = tool.fn(self.store, dict(args))
        except Exception as exc:  # a failing tool is recorded and the run carries on
            message = f"{type(exc).__name__}: {exc}"
            log.emit("run.tool_result", {"step": step, "tool": name, "status": "error", "message": message})
            return {"tool": name, "error": message}
        log.emit("run.tool_result", {"step": step, "tool": name, "status": "ok", "result": result})
        return {"tool": name, "result": result}

    def _budget_stop(
        self,
        log: _EventLog,
        spec: AgentSpec,
        budget: str,
        limit: float,
        used: float,
        steps: int,
        usage: Usage,
    ) -> RunResult:
        log.emit("run.budget_exceeded", {"budget": budget, "limit": limit, "used": used})
        self.metrics.count("BudgetExceeded", {"AgentName": spec.name, "Budget": budget})
        return self._finish(log, spec, RunState.FAILED, BUDGET_STOP[budget], None, steps, usage)

    def _finish(
        self,
        log: _EventLog,
        spec: AgentSpec,
        state: RunState,
        reason: StopReason,
        answer: str | None,
        steps: int,
        usage: Usage,
        error: str | None = None,
    ) -> RunResult:
        data: dict[str, Any] = {"stop_reason": reason.value, "steps": steps, "usage": usage.as_dict()}
        if answer is not None:
            data["answer"] = answer
        if error is not None:
            data["error"] = error[:200]
        log.emit(TERMINAL_EVENTS[state], data)
        self.metrics.count("RunStopped", {"AgentName": spec.name, "StopReason": reason.value})
        if reason is StopReason.CANCELLED:
            self.metrics.count("CancellationHonoured", {"AgentName": spec.name})
        return RunResult(
            run_id=log.run_id,
            tenant_id=log.tenant_id,
            agent=spec.name,
            state=state,
            stop_reason=reason,
            answer=mask_sensitive(answer) if answer is not None else None,
            steps=steps,
            usage=usage,
        )


def step_trail(events: list[dict[str, Any]]) -> list[tuple[int, str]]:
    """The ordered (step, event type) pairs in a stored trail. Two trails with the same trail did the same steps."""
    return [(e["data"]["step"], e["event_type"]) for e in events if "step" in e["data"]]


def describe_tools(tools: dict[str, Tool]) -> list[dict[str, Any]]:
    return [
        {
            "name": t.spec.name,
            "version": t.spec.version,
            "risk": t.spec.risk,
            "description": t.spec.description,
            "required_permissions": list(t.spec.required_permissions),
            "timeout_ms": t.spec.timeout_ms,
            "enabled": t.spec.enabled,
        }
        for t in tools.values()
    ]


def _spec_from_record(record: dict[str, Any]) -> AgentSpec:
    return AgentSpec(**{k: v for k, v in record.items() if k != "id"})


def list_agents(store: Store) -> list[AgentSpec]:
    return [_spec_from_record(r) for r in store.list_records("agent_spec")]


def register_agent(store: Store, tools: dict[str, Tool], spec: AgentSpec, permissions: frozenset[str]) -> AgentSpec:
    if "agent:define" not in permissions:
        raise NotAllowed("agent:define permission required")
    unknown = [t for t in spec.tools if t not in tools]
    if unknown:
        raise UnknownTool(f"unknown tools: {', '.join(unknown)}")
    if store.get_record("agent_spec", spec.name) is not None:
        raise Conflict(f"agent {spec.name} already exists")
    store.put_record("agent_spec", {"id": spec.name, **spec.model_dump()})
    return spec


def start_run(
    runtime: Runtime,
    *,
    tenant_id: str,
    permissions: frozenset[str],
    agent_name: str,
    task: str,
) -> RunResult:
    if "agent:run" not in permissions:
        raise NotAllowed("agent:run permission required")
    record = runtime.store.get_record("agent_spec", agent_name)
    if record is None:
        raise NotFound(f"agent {agent_name} not found")
    return runtime.run(_spec_from_record(record), task, tenant_id=tenant_id, permissions=permissions)


def replay_run(
    runtime: Runtime,
    *,
    tenant_id: str,
    permissions: frozenset[str],
    run_id: str,
    after: int = 0,
    limit: int = 200,
) -> list[dict[str, Any]]:
    if "run:read" not in permissions:
        raise NotAllowed("run:read permission required")
    events = runtime.store.list_events(tenant_id, run_id, after=after, limit=limit)
    if not events and after == 0:
        raise NotFound(f"run {run_id} not found")
    return events


def build_metrics(settings: Settings) -> Metrics:
    if settings.metrics_provider == "cloudwatch":
        return CloudWatchMetrics(settings.aws_region)
    return NullMetrics()
