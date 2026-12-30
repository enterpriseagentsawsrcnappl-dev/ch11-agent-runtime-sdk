"""Test-double tools for the runtime demo, plus the masking every event passes through.

The SDK holds no tools of its own: a host supplies them. These two are doubles that show the shape
(one read-only, one write that needs a permission). Each tool is a plain function (store, args) -> dict,
and side effects happen only here.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Callable

from app.store import Store

RISK_LEVELS = ("read_only", "internal_write", "external_write", "destructive", "financial")
SIDE_EFFECT_RISKS = frozenset({"internal_write", "external_write", "destructive", "financial"})

CARD_RE = re.compile(r"\b\d(?:[ -]?\d){12,18}\b")          # 13-19 digits
PHONE_RE = re.compile(r"(?<!\d)\+\d{7,15}(?!\d)")          # international form only
ACCOUNT_RE = re.compile(r"\bACC-\d{6,10}\b")
EMAIL_RE = re.compile(r"\b([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b")


class ToolError(Exception):
    """A tool refused or could not complete the call. The run records it and continues."""


@dataclass(frozen=True)
class ToolSpec:
    name: str
    version: str
    risk: str
    description: str
    required_permissions: tuple[str, ...] = ()
    timeout_ms: int = 2000
    enabled: bool = True

    def __post_init__(self) -> None:
        if self.risk not in RISK_LEVELS:
            raise ValueError(f"unknown risk level: {self.risk}")


@dataclass(frozen=True)
class Tool:
    spec: ToolSpec
    fn: Callable[[Store, dict[str, Any]], dict[str, Any]]


def mask_sensitive(text: str) -> str:
    """Mask card, phone, account and email values before they reach an event, reply or store."""
    text = CARD_RE.sub(lambda m: "**** **** **** " + re.sub(r"\D", "", m.group(0))[-4:], text)
    text = PHONE_RE.sub(lambda m: "+*** *** " + m.group(0)[-2:], text)
    text = ACCOUNT_RE.sub(lambda m: "ACC-******" + m.group(0)[-2:], text)
    return EMAIL_RE.sub(lambda m: m.group(1) + "***@" + m.group(2), text)


def mask_data(value: Any) -> Any:
    """Apply mask_sensitive to every string inside a JSON-like value."""
    if isinstance(value, str):
        return mask_sensitive(value)
    if isinstance(value, dict):
        return {k: mask_data(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [mask_data(v) for v in value]
    return value


def catalog_lookup(store: Store, args: dict[str, Any]) -> dict[str, Any]:
    query = str(args.get("query", "")).lower()
    words = {w for w in re.findall(r"[a-z0-9]+", query) if len(w) > 2}
    if not words:
        raise ToolError("query needs at least one word of three or more letters")
    matches = []
    for item in store.list_records("catalog"):
        if words & set(re.findall(r"[a-z0-9]+", item["name"].lower())):
            matches.append({"sku": item["id"], "name": item["name"], "price_usd": item["price_usd"]})
    return {"matches": matches[:5]}


def notes_write(store: Store, args: dict[str, Any]) -> dict[str, Any]:
    text = str(args.get("text", "")).strip()
    if not text:
        raise ToolError("text is required")
    note = store.put_record("note", {"text": mask_sensitive(text)[:500]})
    return {"note_id": note["id"]}


def build_tools() -> dict[str, Tool]:
    tools = [
        Tool(ToolSpec(name="catalog.lookup", version="1", risk="read_only",
                      description="Find demo catalog items whose names share words with the query."),
             catalog_lookup),
        Tool(ToolSpec(name="notes.write", version="1", risk="internal_write",
                      description="Store a short internal note (double; needs notes:write).",
                      required_permissions=("notes:write",)),
             notes_write),
    ]
    return {t.spec.name: t for t in tools}
