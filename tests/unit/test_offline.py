"""PRD AC4: the unit suite runs with no AWS credentials and no AWS client is ever built."""

import boto3
from fastapi.testclient import TestClient

from app import main, mcp_server
from app.agent import Runtime, build_metrics
from app.config import Settings
from app.llm import build_model
from app.seed import seed
from app.store import build_store
from app.tools import build_tools


def _no_aws(*args, **kwargs):
    raise AssertionError("an AWS client was created during an offline test")


def test_ac4_default_settings_run_the_full_flow_without_aws(monkeypatch):
    for var in ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_SESSION_TOKEN", "AWS_PROFILE"):
        monkeypatch.delenv(var, raising=False)
    monkeypatch.setattr(boto3, "client", _no_aws)
    monkeypatch.setattr(boto3, "resource", _no_aws)

    settings = Settings()
    store = build_store(settings)
    seed(store)
    runtime = Runtime(store, build_model(settings), build_tools(), metrics=build_metrics(settings))
    main._state.update(store=store, runtime=runtime)
    mcp_server.bind_runtime(runtime)

    client = TestClient(main.app)
    r = client.post("/v1/runs", json={"agent_name": "catalog-helper", "task": "example widget"},
                    headers={"X-Tenant-Id": "tenant-demo", "X-Permissions": "agent:run"})
    assert r.status_code == 201 and r.json()["state"] == "succeeded"


def test_default_backends_are_offline():
    settings = Settings()
    assert settings.store_backend == "memory"
    assert settings.model_provider == "offline"
    assert settings.metrics_provider == "null"
