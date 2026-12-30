"""Tool behaviour, masking, the offline model and the model factory."""

import pytest

from app.config import Settings
from app.llm import BedrockModel, ModelTurn, OfflineModel, build_model
from app.tools import (
    ToolError,
    ToolSpec,
    build_tools,
    catalog_lookup,
    mask_data,
    mask_sensitive,
    notes_write,
)
from app.store import MemoryStore
from app.seed import seed


def test_catalog_lookup_finds_items_sharing_words(store):
    result = catalog_lookup(store, {"query": "show me the example widget"})
    names = [m["name"] for m in result["matches"]]
    assert "Example Widget Alpha" in names and "Example Widget Beta" in names
    assert "Sample Gadget Gamma" not in names


def test_catalog_lookup_needs_a_real_word(store):
    with pytest.raises(ToolError):
        catalog_lookup(store, {"query": "a"})


def test_notes_write_requires_text_and_masks_it(store):
    with pytest.raises(ToolError):
        notes_write(store, {"text": "   "})
    note = notes_write(store, {"text": "email ana.lee@example.com about 4111111111111111"})
    saved = store.get_record("note", note["note_id"])
    assert "ana.lee@example.com" not in saved["text"]
    assert "4111111111111111" not in saved["text"]


def test_mask_sensitive_covers_card_phone_account_and_email():
    text = "card 4111 1111 1111 1111, phone +447700900123, acct ACC-123456, mail jo@example.org"
    masked = mask_sensitive(text)
    assert "4111 1111 1111 1111" not in masked
    assert "+447700900123" not in masked
    assert "ACC-123456" not in masked
    assert "jo@example.org" not in masked
    assert "j***@example.org" in masked


def test_mask_data_walks_nested_values_and_keeps_numbers():
    value = {"a": "jo@example.org", "b": ["ACC-123456", 3, None], "c": {"d": 1.5, "e": True}}
    out = mask_data(value)
    assert out["a"] == "j***@example.org"
    assert out["b"] == ["ACC-******56", 3, None]
    assert out["c"] == {"d": 1.5, "e": True}


def test_tool_spec_rejects_unknown_risk():
    with pytest.raises(ValueError):
        ToolSpec(name="x", version="1", risk="maybe", description="bad")


def test_build_tools_names_match_their_specs():
    tools = build_tools()
    assert set(tools) == {"catalog.lookup", "notes.write"}
    assert all(t.spec.name == key for key, t in tools.items())


def test_offline_model_looks_up_then_answers_with_names(store):
    model = OfflineModel()
    first = model.decide("example widget", [], ("catalog.lookup",))
    assert first.kind == "tool" and first.tool == "catalog.lookup" and first.args == {"query": "example widget"}
    obs = [{"tool": "catalog.lookup", "result": catalog_lookup(store, first.args)}]
    final = model.decide("example widget", obs, ("catalog.lookup",))
    assert final.kind == "answer" and "Example Widget Alpha" in final.answer


def test_offline_model_answers_directly_when_no_tool_is_allowed():
    turn = OfflineModel().decide("hello", [], ())
    assert turn.kind == "answer" and "hello" in turn.answer


def test_offline_model_reports_a_failed_tool_and_empty_matches():
    model = OfflineModel()
    failed = model.decide("q", [{"tool": "catalog.lookup", "error": "down"}], ("catalog.lookup",))
    assert "could not finish" in failed.answer
    empty = model.decide("q", [{"tool": "catalog.lookup", "result": {"matches": []}}], ("catalog.lookup",))
    assert empty.answer == "No catalog items matched your request."


def test_build_model_defaults_to_offline():
    assert isinstance(build_model(Settings()), OfflineModel)


def test_model_turn_defaults_are_empty():
    turn = ModelTurn(kind="answer", answer="x")
    assert turn.args == {} and turn.prompt_tokens == 0 and turn.tool is None


def test_seed_is_idempotent():
    store = MemoryStore()
    seed(store)
    seed(store)
    assert len(store.list_records("catalog")) == 3
    assert len(store.list_records("agent_spec")) == 1
