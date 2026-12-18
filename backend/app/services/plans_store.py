"""Saved activity plans.

Storage backend:
  * DynamoDB when ``PLANS_TABLE`` is set (partition key ``user_id``, sort key ``id``).
  * Otherwise a local JSON file under the data directory (for local development).

Without authentication, the frontend generates an anonymous ``user_id`` and keeps
it in localStorage. When Cognito is added, the user id comes from the JWT instead.
"""
from __future__ import annotations

import json
import threading
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from ..config import settings

_lock = threading.Lock()
_FILE = settings.data_dir / "plans.json"


def _to_dynamo(obj: Any) -> Any:
    return json.loads(json.dumps(obj), parse_float=Decimal)


def _from_dynamo(obj: Any) -> Any:
    if isinstance(obj, list):
        return [_from_dynamo(x) for x in obj]
    if isinstance(obj, dict):
        return {k: _from_dynamo(v) for k, v in obj.items()}
    if isinstance(obj, Decimal):
        return int(obj) if obj == obj.to_integral_value() else float(obj)
    return obj


class _FileStore:
    def _read(self) -> list[dict[str, Any]]:
        if not _FILE.exists():
            return []
        try:
            return json.loads(_FILE.read_text())
        except json.JSONDecodeError:
            return []

    def _write(self, plans: list[dict[str, Any]]):
        tmp = _FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(plans, indent=2))
        tmp.replace(_FILE)

    def list(self, user_id: str) -> list[dict[str, Any]]:
        with _lock:
            return [p for p in self._read() if p.get("user_id") == user_id]

    def put(self, plan: dict[str, Any]):
        with _lock:
            plans = self._read()
            plans.append(plan)
            self._write(plans)

    def delete(self, user_id: str, plan_id: str) -> bool:
        with _lock:
            plans = self._read()
            kept = [p for p in plans if not (p.get("id") == plan_id and p.get("user_id") == user_id)]
            self._write(kept)
            return len(kept) != len(plans)


class _DynamoStore:
    def __init__(self, table: str):
        import boto3

        self.table = boto3.resource("dynamodb", region_name=settings.aws_region).Table(table)

    def list(self, user_id: str) -> list[dict[str, Any]]:
        from boto3.dynamodb.conditions import Key

        resp = self.table.query(KeyConditionExpression=Key("user_id").eq(user_id))
        return _from_dynamo(resp.get("Items", []))

    def put(self, plan: dict[str, Any]):
        self.table.put_item(Item=_to_dynamo(plan))

    def delete(self, user_id: str, plan_id: str) -> bool:
        resp = self.table.delete_item(Key={"user_id": user_id, "id": plan_id}, ReturnValues="ALL_OLD")
        return "Attributes" in resp


_store = _DynamoStore(settings.plans_table) if settings.plans_table else _FileStore()


def backend_name() -> str:
    return "dynamodb" if settings.plans_table else "local-file"


def list_plans(user_id: str) -> list[dict[str, Any]]:
    plans = _store.list(user_id)
    plans.sort(key=lambda p: (p.get("slot", {}).get("start", ""), p.get("created_at", "")))
    return plans


def create_plan(user_id: str, data: dict[str, Any]) -> dict[str, Any]:
    plan = {
        "id": uuid.uuid4().hex[:12],
        "user_id": user_id,
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        **data,
    }
    _store.put(plan)
    return plan


def delete_plan(user_id: str, plan_id: str) -> bool:
    return _store.delete(user_id, plan_id)
