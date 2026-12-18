"""Data-confidence scoring, kept separate from suitability.

Confidence answers "how much should you trust these numbers?" — not "how good is
the slot?". It starts at 100 and loses points for each documented weakness.
"""
from __future__ import annotations

from typing import Any

# Penalties (points) — documented here so they can be tuned.
PENALTY_MODEL_ONLY_AIR = 25          # air quality from a coarse model grid with no station observation nearby
PENALTY_PER_MISSING_VAR = 7          # each scoring variable that is unavailable for the slot
PENALTY_STALE_CACHE = 10             # upstream API failed and we are serving an expired cached copy
DEMO_CAP = 20                        # demonstration data can never exceed this confidence

HORIZON_PENALTIES = [(6, 0), (24, 4), (48, 10), (72, 16), (10_000, 24)]           # hours ahead → penalty
STATION_DISTANCE_PENALTIES = [(2, 0), (5, 4), (10, 8), (20, 14), (10_000, 20)]    # km → penalty
STATION_AGE_PENALTIES = [(2, 0), (4, 4), (8, 8), (24, 14), (10_000, 20)]          # hours since observation → penalty


def _lookup(value: float, table: list[tuple[float, int]]) -> int:
    for limit, pen in table:
        if value <= limit:
            return pen
    return table[-1][1]


def compute_confidence(
    *,
    hours_ahead: float,
    missing: list[str],
    station: dict[str, Any] | None,
    station_age_hours: float | None,
    weather_cache: str,
    air_cache: str,
    demo: bool,
) -> dict[str, Any]:
    score = 100.0
    factors: list[dict[str, Any]] = []

    def deduct(points: float, label: str):
        nonlocal score
        if points > 0:
            score -= points
            factors.append({"label": label, "impact": -round(points)})

    deduct(_lookup(max(hours_ahead, 0), HORIZON_PENALTIES), f"Forecast is {round(max(hours_ahead, 0))} h ahead")

    if station and station.get("has_reading"):
        d = station.get("distance_km", 0.0)
        deduct(_lookup(d, STATION_DISTANCE_PENALTIES), f"Nearest CPCB station is {d:.1f} km away")
        if station_age_hours is not None:
            deduct(_lookup(station_age_hours, STATION_AGE_PENALTIES), f"Station reading is {station_age_hours:.1f} h old")
        deduct(PENALTY_MODEL_ONLY_AIR / 2, "Future air quality still relies on a ~40 km model forecast")
    else:
        deduct(PENALTY_MODEL_ONLY_AIR, "Air quality from a ~40 km model grid; no live station reading")

    for m in missing:
        deduct(PENALTY_PER_MISSING_VAR, f"Missing data: {m}")

    if weather_cache == "stale":
        deduct(PENALTY_STALE_CACHE, "Weather API unavailable; using an older cached forecast")
    if air_cache == "stale":
        deduct(PENALTY_STALE_CACHE, "Air-quality API unavailable; using an older cached forecast")

    if demo:
        if score > DEMO_CAP:
            factors.append({"label": "Demonstration data, not real conditions", "impact": -round(score - DEMO_CAP)})
        score = min(score, DEMO_CAP)

    score = max(0, min(100, round(score)))
    level = "High" if score >= 75 else "Medium" if score >= 50 else "Low"
    return {"score": score, "level": level, "factors": factors}
