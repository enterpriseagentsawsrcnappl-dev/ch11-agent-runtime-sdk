"""Store protocol behaviour on the memory backend, and the backend selection."""

from decimal import Decimal

from app.config import Settings
from app.store import MemoryStore, _plain, build_store, clamp_limit


def _event(seq, run="r1", tenant="t1"):
    return {"run_id": run, "tenant_id": tenant, "seq": seq, "event_id": f"e{seq}", "event_type": "run.step",
            "trace_id": "tr", "occurred_at": "2026-01-01T00:00:00+00:00", "data": {"step": seq}}


def test_records_round_trip_and_copy_on_read():
    store = MemoryStore()
    saved = store.put_record("thing", {"name": "a"})
    assert saved["id"]
    fetched = store.get_record("thing", saved["id"])
    fetched["name"] = "changed"
    assert store.get_record("thing", saved["id"])["name"] == "a"
    assert store.get_record("thing", "missing") is None


def test_list_records_filters_by_kind():
    store = MemoryStore()
    store.put_record("a", {"id": "1"})
    store.put_record("b", {"id": "2"})
    assert [r["id"] for r in store.list_records("a")] == ["1"]


def test_list_events_filters_run_tenant_and_cursor_and_orders_by_seq():
    store = MemoryStore()
    for seq in (3, 1, 2):
        store.append_event(_event(seq))
    store.append_event(_event(4, run="r2"))
    store.append_event(_event(5, tenant="t2"))
    seqs = [e["seq"] for e in store.list_events("t1", "r1", after=0)]
    assert seqs == [1, 2, 3]
    assert [e["seq"] for e in store.list_events("t1", "r1", after=1)] == [2, 3]


def test_list_events_limit_is_clamped_between_1_and_500():
    assert clamp_limit(0) == 1 and clamp_limit(-4) == 1
    assert clamp_limit(9999) == 500 and clamp_limit(20) == 20


def test_append_event_is_idempotent_on_run_and_seq():
    store = MemoryStore()
    assert store.append_event(_event(1)) is True
    assert store.append_event(_event(1)) is False


def test_build_store_defaults_to_memory():
    assert isinstance(build_store(Settings()), MemoryStore)


def test_plain_converts_decimals_to_int_or_float():
    assert _plain({"a": Decimal("3"), "b": [Decimal("1.5")], "c": "x"}) == {"a": 3, "b": [1.5], "c": "x"}
