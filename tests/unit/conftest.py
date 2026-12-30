import pytest

from app.agent import AgentSpec, RecordingMetrics, Runtime
from app.llm import OfflineModel
from app.seed import seed
from app.store import MemoryStore
from app.tools import build_tools
from tests.unit.doubles import FakeClock

TENANT = "tenant-demo"
RUN_PERMS = frozenset({"agent:run", "run:read", "agent:define"})


@pytest.fixture
def store():
    s = MemoryStore()
    seed(s)
    return s


@pytest.fixture
def metrics():
    return RecordingMetrics()


@pytest.fixture
def clock():
    return FakeClock(step=0.0)


@pytest.fixture
def make_runtime(store, metrics, clock):
    def _make(model=None, tools=None, clk=None):
        return Runtime(store, model or OfflineModel(), tools or build_tools(),
                       metrics=metrics, clock=clk or clock)
    return _make


@pytest.fixture
def runtime(make_runtime):
    return make_runtime()


@pytest.fixture
def spec():
    return AgentSpec(name="catalog-helper", tools=["catalog.lookup"], max_steps=4,
                     token_budget=2000, time_budget_s=10.0)
