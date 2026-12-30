"""HTTP API for the agent runtime. Swagger UI is served at /docs, OpenAPI at /openapi.json.

The tenant comes from the X-Tenant-Id header and permissions from X-Permissions, both set by the gateway.
Neither is read from the request body. Errors use {"code", "message"}.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app import mcp_server
from app.agent import (
    AGENT_NAME_PATTERN,
    AgentSpec,
    Conflict,
    NotAllowed,
    NotFound,
    Runtime,
    UnknownTool,
    build_metrics,
    describe_tools,
    list_agents,
    register_agent,
    replay_run,
    start_run,
)
from app.config import Settings, get_settings
from app.llm import build_model
from app.seed import seed
from app.store import Store, build_store
from app.tools import build_tools

@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    startup()
    yield


app = FastAPI(
    lifespan=lifespan,
    title="Agent Runtime SDK with Budgets and Cancellation (ch11)",
    version="0.1.0",
    description="Runs registered agents under step, token and time budgets. Stops a run on cancellation "
                "and records every step as an ordered event trail that can be replayed.",
)


class ErrorOut(BaseModel):
    code: str
    message: str


class ToolOut(BaseModel):
    name: str
    version: str
    risk: str
    description: str
    required_permissions: list[str]
    timeout_ms: int
    enabled: bool


class RunIn(BaseModel):
    agent_name: str = Field(pattern=AGENT_NAME_PATTERN, examples=["catalog-helper"])
    task: str = Field(min_length=1, max_length=2000, examples=["find the demo widget"])


class RunOut(BaseModel):
    run_id: str
    agent: str
    state: str = Field(description="succeeded, failed or cancelled")
    stop_reason: str = Field(description="completed, cancelled, or the budget or error that stopped the run")
    answer: str | None
    steps: int
    usage: dict[str, Any]


class EventOut(BaseModel):
    run_id: str
    seq: int = Field(description="Position in the run's trail; clients resume with ?after=<seq>.")
    event_id: str
    event_type: str
    trace_id: str
    occurred_at: str
    data: dict[str, Any]


class CancelOut(BaseModel):
    run_id: str
    status: str


_state: dict[str, Any] = {}


def get_runtime() -> Runtime:
    return _state["runtime"]


def get_store() -> Store:
    return _state["store"]


def get_tenant(request: Request) -> str:
    tenant = request.headers.get("X-Tenant-Id")
    if not tenant:
        raise HTTPException(status_code=401, detail={"code": "unauthenticated", "message": "X-Tenant-Id header is required"})
    return tenant


def get_permissions(request: Request) -> frozenset[str]:
    raw = request.headers.get("X-Permissions", "")
    return frozenset(p.strip() for p in raw.split(",") if p.strip())


def _raise(status: int, code: str, message: str) -> None:
    raise HTTPException(status_code=status, detail={"code": code, "message": message})


def startup() -> None:
    settings: Settings = get_settings()
    store = build_store(settings)
    seed(store)
    runtime = Runtime(store, build_model(settings), build_tools(), metrics=build_metrics(settings))
    _state.update(store=store, runtime=runtime)
    mcp_server.bind_runtime(runtime)


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException) -> JSONResponse:
    detail = exc.detail if isinstance(exc.detail, dict) else {"code": "error", "message": str(exc.detail)}
    return JSONResponse(status_code=exc.status_code, content=detail)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
    message = "; ".join(f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in exc.errors())
    return JSONResponse(status_code=422, content={"code": "validation_error", "message": message})


@app.get("/health/live", tags=["health"], summary="Liveness probe")
def live() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/ready", tags=["health"], summary="Readiness probe")
def ready() -> dict[str, str]:
    settings = get_settings()
    return {"status": "ok", "model": settings.model_provider, "store": settings.store_backend}


@app.get("/v1/tools", response_model=list[ToolOut], tags=["tools"],
         summary="List the tools the host provides, with their risk level and required permissions")
def list_tools() -> list[ToolOut]:
    return [ToolOut(**t) for t in describe_tools(get_runtime().tools)]


@app.get("/v1/agent-specs", response_model=list[AgentSpec], tags=["agents"],
         summary="List registered agent specs")
def list_agent_specs(store: Store = Depends(get_store)) -> list[AgentSpec]:
    return list_agents(store)


@app.post("/v1/agent-specs", response_model=AgentSpec, status_code=201, tags=["agents"],
          summary="Register a validated agent spec (needs agent:define)",
          responses={403: {"model": ErrorOut}, 409: {"model": ErrorOut}, 422: {"model": ErrorOut}})
def create_agent_spec(body: AgentSpec, tenant: str = Depends(get_tenant),
                      permissions: frozenset[str] = Depends(get_permissions)) -> AgentSpec:
    try:
        return register_agent(get_store(), get_runtime().tools, body, permissions)
    except NotAllowed as exc:
        _raise(403, "forbidden", str(exc))
    except Conflict as exc:
        _raise(409, "conflict", str(exc))
    except UnknownTool as exc:
        _raise(422, "unknown_tool", str(exc))


@app.post("/v1/runs", response_model=RunOut, status_code=201, tags=["runs"],
          summary="Run a registered agent to completion or to its budget (needs agent:run)",
          responses={401: {"model": ErrorOut}, 403: {"model": ErrorOut}, 404: {"model": ErrorOut}})
def create_run(body: RunIn, tenant: str = Depends(get_tenant),
               permissions: frozenset[str] = Depends(get_permissions)) -> RunOut:
    try:
        result = start_run(get_runtime(), tenant_id=tenant, permissions=permissions,
                           agent_name=body.agent_name, task=body.task)
    except NotAllowed as exc:
        _raise(403, "forbidden", str(exc))
    except NotFound as exc:
        _raise(404, "not_found", str(exc))
    return RunOut(**result.as_dict())


@app.post("/v1/runs/{run_id}/cancel", response_model=CancelOut, status_code=202, tags=["runs"],
          summary="Request cancellation of an in-flight run; it stops before its next step",
          responses={401: {"model": ErrorOut}, 404: {"model": ErrorOut}})
def cancel_run(run_id: str, tenant: str = Depends(get_tenant)) -> CancelOut:
    if not get_runtime().request_cancel(run_id, tenant):
        _raise(404, "not_found", "run is not in flight for this tenant")
    return CancelOut(run_id=run_id, status="cancel_requested")


@app.get("/v1/runs/{run_id}/events", response_model=list[EventOut], tags=["runs"],
         summary="Replay a run's ordered event trail (needs run:read)",
         responses={401: {"model": ErrorOut}, 403: {"model": ErrorOut}, 404: {"model": ErrorOut}})
def run_events(run_id: str, after: int = Query(0, ge=0, description="Return events with seq greater than this."),
               limit: int = Query(200, ge=1, le=500), tenant: str = Depends(get_tenant),
               permissions: frozenset[str] = Depends(get_permissions)) -> list[EventOut]:
    try:
        events = replay_run(get_runtime(), tenant_id=tenant, permissions=permissions, run_id=run_id,
                            after=after, limit=limit)
    except NotAllowed as exc:
        _raise(403, "forbidden", str(exc))
    except NotFound as exc:
        _raise(404, "not_found", str(exc))
    return [EventOut(**e) for e in events]
