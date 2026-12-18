"""Small TTL cache for external API responses.

Entries are kept in memory and mirrored to disk so a restart (or a Lambda cold
start with a mounted /tmp) can still serve recent data. Expired entries are
retained so they can be served as clearly-labelled *stale* data when an upstream
API is down; callers decide whether stale data is acceptable.
"""
from __future__ import annotations

import hashlib
import json
import threading
import time
from dataclasses import dataclass
from typing import Any

from .config import settings

_CACHE_DIR = settings.data_dir / "cache"
_CACHE_DIR.mkdir(parents=True, exist_ok=True)
_lock = threading.Lock()
_mem: dict[str, tuple[float, Any]] = {}


@dataclass
class CacheHit:
    value: Any
    stored_at: float
    fresh: bool

    @property
    def age_seconds(self) -> float:
        return time.time() - self.stored_at


def _path(key: str):
    return _CACHE_DIR / (hashlib.sha1(key.encode()).hexdigest() + ".json")


def get(key: str, ttl: int) -> CacheHit | None:
    with _lock:
        entry = _mem.get(key)
    if entry is None:
        p = _path(key)
        if p.exists():
            try:
                raw = json.loads(p.read_text())
                entry = (raw["stored_at"], raw["value"])
                with _lock:
                    _mem[key] = entry
            except Exception:
                entry = None
    if entry is None:
        return None
    stored_at, value = entry
    return CacheHit(value=value, stored_at=stored_at, fresh=(time.time() - stored_at) < ttl)


def put(key: str, value: Any) -> float:
    now = time.time()
    with _lock:
        _mem[key] = (now, value)
    try:
        _path(key).write_text(json.dumps({"stored_at": now, "value": value}))
    except Exception:
        pass
    return now
