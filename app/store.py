"""Store protocol for agent specs (records) and the run event trail (events).

MemoryStore serves tests and the local demo. PostgresStore is the compose stack (run_events and records
tables). DynamoDBEventStore is the PRD's AWS adapter; it is used only when configured and is not run offline.
Event writes are idempotent on (run_id, seq): a retried append does not create a second event.
"""

from __future__ import annotations

import json
import uuid
from decimal import Decimal
from typing import TYPE_CHECKING, Any, Protocol

if TYPE_CHECKING:
    from app.config import Settings

MAX_PAGE = 500


def clamp_limit(limit: int) -> int:
    return max(1, min(limit, MAX_PAGE))


class Store(Protocol):
    def put_record(self, kind: str, record: dict[str, Any]) -> dict[str, Any]: ...
    def get_record(self, kind: str, record_id: str) -> dict[str, Any] | None: ...
    def list_records(self, kind: str) -> list[dict[str, Any]]: ...
    def append_event(self, event: dict[str, Any]) -> bool: ...
    def list_events(self, tenant_id: str, run_id: str, after: int = 0, limit: int = 200) -> list[dict[str, Any]]: ...


class MemoryStore:
    def __init__(self) -> None:
        self._records: dict[tuple[str, str], dict[str, Any]] = {}
        self._events: dict[tuple[str, int], dict[str, Any]] = {}

    def put_record(self, kind: str, record: dict[str, Any]) -> dict[str, Any]:
        rec = dict(record)
        rec.setdefault("id", str(uuid.uuid4()))
        self._records[(kind, rec["id"])] = rec
        return dict(rec)

    def get_record(self, kind: str, record_id: str) -> dict[str, Any] | None:
        rec = self._records.get((kind, record_id))
        return dict(rec) if rec else None

    def list_records(self, kind: str) -> list[dict[str, Any]]:
        return [dict(v) for (k, _), v in self._records.items() if k == kind]

    def append_event(self, event: dict[str, Any]) -> bool:
        key = (event["run_id"], event["seq"])
        if key in self._events:
            return False
        self._events[key] = dict(event)
        return True

    def list_events(self, tenant_id: str, run_id: str, after: int = 0, limit: int = 200) -> list[dict[str, Any]]:
        rows = sorted(
            (e for (r, s), e in self._events.items() if r == run_id and e["tenant_id"] == tenant_id and s > after),
            key=lambda e: e["seq"],
        )
        return [dict(e) for e in rows[: clamp_limit(limit)]]


class PostgresStore:
    """Records and events as tables in PostgreSQL. Creates its tables on first use."""

    def __init__(self, database_url: str) -> None:
        import psycopg

        self._conn = psycopg.connect(database_url, autocommit=True)
        self._conn.execute(
            "CREATE TABLE IF NOT EXISTS records ("
            " kind text NOT NULL, id text NOT NULL, data jsonb NOT NULL,"
            " created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (kind, id))"
        )
        self._conn.execute(
            "CREATE TABLE IF NOT EXISTS run_events ("
            " run_id text NOT NULL, seq integer NOT NULL, event_id uuid NOT NULL,"
            " tenant_id text NOT NULL, event_type text NOT NULL, trace_id text NOT NULL,"
            " occurred_at timestamptz NOT NULL, data jsonb NOT NULL, PRIMARY KEY (run_id, seq))"
        )

    def put_record(self, kind: str, record: dict[str, Any]) -> dict[str, Any]:
        rec = dict(record)
        rec.setdefault("id", str(uuid.uuid4()))
        self._conn.execute(
            "INSERT INTO records (kind, id, data) VALUES (%s, %s, %s::jsonb) "
            "ON CONFLICT (kind, id) DO UPDATE SET data = EXCLUDED.data",
            (kind, rec["id"], json.dumps(rec)),
        )
        return rec

    def get_record(self, kind: str, record_id: str) -> dict[str, Any] | None:
        row = self._conn.execute("SELECT data FROM records WHERE kind = %s AND id = %s", (kind, record_id)).fetchone()
        return row[0] if row else None

    def list_records(self, kind: str) -> list[dict[str, Any]]:
        rows = self._conn.execute("SELECT data FROM records WHERE kind = %s ORDER BY created_at", (kind,)).fetchall()
        return [r[0] for r in rows]

    def append_event(self, event: dict[str, Any]) -> bool:
        from datetime import datetime

        cur = self._conn.execute(
            "INSERT INTO run_events (run_id, seq, event_id, tenant_id, event_type, trace_id, occurred_at, data) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s::jsonb) ON CONFLICT (run_id, seq) DO NOTHING",
            (
                event["run_id"], event["seq"], event["event_id"], event["tenant_id"], event["event_type"],
                event["trace_id"], datetime.fromisoformat(event["occurred_at"]), json.dumps(event["data"]),
            ),
        )
        return cur.rowcount == 1

    def list_events(self, tenant_id: str, run_id: str, after: int = 0, limit: int = 200) -> list[dict[str, Any]]:
        rows = self._conn.execute(
            "SELECT run_id, seq, event_id, tenant_id, event_type, trace_id, occurred_at, data FROM run_events "
            "WHERE tenant_id = %s AND run_id = %s AND seq > %s ORDER BY seq ASC LIMIT %s",
            (tenant_id, run_id, after, clamp_limit(limit)),
        ).fetchall()
        return [
            {
                "run_id": r[0], "seq": r[1], "event_id": str(r[2]), "tenant_id": r[3], "event_type": r[4],
                "trace_id": r[5], "occurred_at": r[6].isoformat(), "data": r[7],
            }
            for r in rows
        ]


def _plain(value: Any) -> Any:
    """Turn DynamoDB Decimal numbers back into int or float."""
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    if isinstance(value, dict):
        return {k: _plain(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_plain(v) for v in value]
    return value


class DynamoDBEventStore:
    """Run events on Amazon DynamoDB (partition key run_id, sort key seq). Not exercised offline.

    Agent specs stay in memory in this adapter; the PRD's DynamoDB scope is the event store only.
    Tenant filtering happens after the query, which is fine for a demo, not for large runs.
    """

    def __init__(self, table_name: str, region: str) -> None:
        import boto3

        self._table = boto3.resource("dynamodb", region_name=region).Table(table_name)
        self._records = MemoryStore()

    def put_record(self, kind: str, record: dict[str, Any]) -> dict[str, Any]:
        return self._records.put_record(kind, record)

    def get_record(self, kind: str, record_id: str) -> dict[str, Any] | None:
        return self._records.get_record(kind, record_id)

    def list_records(self, kind: str) -> list[dict[str, Any]]:
        return self._records.list_records(kind)

    def append_event(self, event: dict[str, Any]) -> bool:
        from botocore.exceptions import ClientError

        item = json.loads(json.dumps(event), parse_float=Decimal)
        try:
            self._table.put_item(
                Item=item,
                ConditionExpression="attribute_not_exists(run_id) AND attribute_not_exists(seq)",
            )
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise
        return True

    def list_events(self, tenant_id: str, run_id: str, after: int = 0, limit: int = 200) -> list[dict[str, Any]]:
        from boto3.dynamodb.conditions import Key

        items: list[dict[str, Any]] = []
        kwargs: dict[str, Any] = {"KeyConditionExpression": Key("run_id").eq(run_id) & Key("seq").gt(after)}
        while True:
            resp = self._table.query(**kwargs)
            items.extend(_plain(i) for i in resp.get("Items", []))
            if "LastEvaluatedKey" not in resp:
                break
            kwargs["ExclusiveStartKey"] = resp["LastEvaluatedKey"]
        mine = sorted((i for i in items if i["tenant_id"] == tenant_id), key=lambda i: i["seq"])
        return mine[: clamp_limit(limit)]


def build_store(settings: Settings) -> Store:
    if settings.store_backend == "postgres" and settings.database_url:
        return PostgresStore(settings.database_url)
    if settings.store_backend == "dynamodb":
        return DynamoDBEventStore(settings.dynamodb_table, settings.aws_region)
    return MemoryStore()
