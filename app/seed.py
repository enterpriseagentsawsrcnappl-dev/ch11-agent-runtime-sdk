"""Demo data only: a synthetic catalog and one registered agent spec. No real data."""

from __future__ import annotations

from app.store import Store

CATALOG = [
    {"id": "SKU-DEMO-001", "name": "Example Widget Alpha", "price_usd": 9.5},
    {"id": "SKU-DEMO-002", "name": "Example Widget Beta", "price_usd": 14.0},
    {"id": "SKU-DEMO-003", "name": "Sample Gadget Gamma", "price_usd": 21.25},
]

DEMO_AGENT = {
    "name": "catalog-helper",
    "description": "Answers questions about the demo catalog.",
    "tools": ["catalog.lookup"],
    "max_steps": 4,
    "token_budget": 2000,
    "time_budget_s": 10.0,
}


def seed(store: Store) -> None:
    if not store.list_records("catalog"):
        for item in CATALOG:
            store.put_record("catalog", item)
    if store.get_record("agent_spec", DEMO_AGENT["name"]) is None:
        store.put_record("agent_spec", {"id": DEMO_AGENT["name"], **DEMO_AGENT})
