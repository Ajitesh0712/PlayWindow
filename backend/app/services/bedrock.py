"""AI explanations of *already calculated* recommendations, via Claude on Amazon Bedrock.

The model only rewrites the supplied numbers into prose. It never computes scores.
If Bedrock is not configured, refuses, or fails, the caller falls back to the
deterministic explainer in ``engine/explain.py``.
"""
from __future__ import annotations

import json
import logging
from typing import Any

from ..config import settings

log = logging.getLogger("playwindow.bedrock")

DEFAULT_MODEL_ID = "anthropic.claude-opus-5-5"

SYSTEM_PROMPT = """You explain outdoor-activity recommendations produced by a deterministic scoring engine.

Rules:
- Use ONLY the numbers and facts in the JSON you are given. Never invent, estimate or round into new measurements.
- If a value is null or listed as missing, say it is unavailable; do not guess it.
- Never say an activity is safe, healthy or medically advisable. The score compares conditions between time windows; it is not health advice.
- Explain why the top windows rank above the others, and how locations differ if more than one is compared.
- State the uncertainty plainly: air quality comes from a coarse (~40 km) model forecast unless a station reading is supplied, and a monitoring station's reading may not match conditions at the chosen park.
- Mention the confidence level of the top pick.
- Write 4–6 short sentences of plain prose for a general audience. No headings, no bullet points, no markdown."""


def is_configured() -> bool:
    return settings.bedrock_enabled


def _compact(payload: dict[str, Any]) -> dict[str, Any]:
    """Trim the recommendation payload to what the model needs."""
    def slot_view(s: dict[str, Any]) -> dict[str, Any]:
        return {
            "rank": s.get("rank"),
            "location": s.get("location_name"),
            "window": s.get("label"),
            "date": (s.get("start") or "")[:10],
            "score": s.get("score"),
            "component_scores": {k: v.get("score") for k, v in (s.get("components") or {}).items()},
            "metrics": s.get("metrics"),
            "missing": s.get("missing"),
            "flags": s.get("flags"),
            "confidence": {k: s.get("confidence", {}).get(k) for k in ("score", "level")},
            "station": s.get("station"),
        }

    slots = payload.get("slots") or []
    return {
        "activity": payload.get("request", {}).get("activity_label") or payload.get("activity"),
        "weights": payload.get("profile", {}).get("weights"),
        "top_windows": [slot_view(s) for s in (payload.get("top") or slots[:3])],
        "lowest_window": slot_view(slots[-1]) if slots else None,
        "locations": [
            {k: l.get(k) for k in ("name", "best_score", "average_score")} for l in payload.get("locations", [])
        ],
        "air_quality_source": (payload.get("sources") or {}).get("air_quality", {}).get("name"),
        "data_kind": "demonstration data (not real)" if payload.get("request", {}).get("demo") else "live forecast",
    }


def explain(payload: dict[str, Any]) -> str | None:
    """Return an AI explanation, or ``None`` if Bedrock is unavailable or declines."""
    if not is_configured():
        return None
    try:
        from anthropic import AnthropicBedrock, AnthropicBedrockMantle  # imported lazily: optional dependency
    except ImportError:
        log.warning("anthropic[bedrock] not installed; using deterministic explanations")
        return None
    try:
        if settings.bedrock_client == "runtime":
            client = AnthropicBedrock(aws_region=settings.aws_region)
        else:
            client = AnthropicBedrockMantle(aws_region=settings.aws_region)
        response = client.messages.create(
            model=settings.bedrock_model_id or DEFAULT_MODEL_ID,
            max_tokens=2000,
            system=SYSTEM_PROMPT,
            output_config={"effort": "low"},
            messages=[{"role": "user", "content": "Recommendation data:\n" + json.dumps(_compact(payload), default=str)}],
        )
    except Exception as exc:  # network, auth, throttling: fall back quietly
        log.warning("Bedrock explanation failed: %s", exc)
        return None
    if response.stop_reason == "refusal":
        return None
    text = "".join(b.text for b in response.content if getattr(b, "type", None) == "text").strip()
    return text or None
