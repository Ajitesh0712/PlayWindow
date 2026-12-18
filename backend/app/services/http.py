"""Shared HTTP helpers with caching and graceful degradation."""
from __future__ import annotations

import json
import logging
import time
from typing import Any

import httpx

from .. import cache
from ..config import settings

log = logging.getLogger("playwindow.http")


class UpstreamError(Exception):
    """Raised when an upstream API fails and there is no usable cached copy."""

    def __init__(self, source: str, message: str):
        super().__init__(f"{source}: {message}")
        self.source = source
        self.message = message


def fetch_json_cached(
    *,
    source: str,
    url: str,
    params: dict[str, Any] | None,
    ttl: int,
    method: str = "GET",
    data: dict[str, Any] | None = None,
    timeout: float = 20.0,
    allow_stale: bool = True,
) -> tuple[Any, dict[str, Any]]:
    """Fetch JSON with a TTL cache.

    Returns ``(payload, meta)`` where ``meta`` describes provenance:
    ``{"cache": "live"|"cached"|"stale", "fetched_at": epoch, "age_seconds": float}``.
    """
    key = json.dumps({"u": url, "p": params, "d": data, "m": method}, sort_keys=True)
    hit = cache.get(key, ttl)
    if hit and hit.fresh:
        return hit.value, {"cache": "cached", "fetched_at": hit.stored_at, "age_seconds": hit.age_seconds}

    try:
        with httpx.Client(timeout=timeout, headers={"User-Agent": settings.user_agent}) as client:
            if method == "POST":
                r = client.post(url, data=data, params=params)
            else:
                r = client.get(url, params=params)
        r.raise_for_status()
        payload = r.json()
        if isinstance(payload, dict) and payload.get("error") is True:
            raise UpstreamError(source, str(payload.get("reason", "error")))
        stored = cache.put(key, payload)
        return payload, {"cache": "live", "fetched_at": stored, "age_seconds": 0.0}
    except (httpx.HTTPError, ValueError, UpstreamError) as exc:
        log.warning("%s request failed: %s", source, exc)
        if hit and allow_stale:
            return hit.value, {"cache": "stale", "fetched_at": hit.stored_at, "age_seconds": time.time() - hit.stored_at}
        raise UpstreamError(source, str(exc)) from exc
