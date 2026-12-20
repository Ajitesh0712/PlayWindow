"""Weather forecasts from the Open-Meteo Forecast API (https://open-meteo.com/en/docs).

Open-Meteo values are *model forecasts* (and model-derived "current" conditions),
not ground observations. Every series returned carries that label.
"""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from ..config import settings
from .http import fetch_json_cached

URL = "https://api.open-meteo.com/v1/forecast"
HOURLY = [
    "temperature_2m",
    "apparent_temperature",
    "relative_humidity_2m",
    "wind_speed_10m",
    "wind_gusts_10m",
    "precipitation_probability",
    "precipitation",
    "visibility",
    "uv_index",
    "is_day",
    "weather_code",
]
CURRENT = [
    "temperature_2m",
    "apparent_temperature",
    "relative_humidity_2m",
    "wind_speed_10m",
    "precipitation",
    "weather_code",
    "is_day",
]


def _date_range(days: int, cap: int) -> dict[str, str]:
    """Explicit local start/end dates, so cached responses are tied to the calendar
    day they cover (a "next N days" request made before midnight must not be reused after it)."""
    today = datetime.now(ZoneInfo(settings.timezone)).date()
    n = max(1, min(days, cap))
    return {"start_date": today.isoformat(), "end_date": (today + timedelta(days=n - 1)).isoformat()}


def get_forecast(lat: float, lon: float, days: int = 4) -> dict[str, Any]:
    params = {
        "latitude": round(lat, 3),
        "longitude": round(lon, 3),
        "hourly": ",".join(HOURLY),
        "current": ",".join(CURRENT),
        "daily": "sunrise,sunset",
        "timezone": settings.timezone,
        **_date_range(days, 7),
        "wind_speed_unit": "kmh",
    }
    payload, meta = fetch_json_cached(source="open-meteo-weather", url=URL, params=params, ttl=settings.weather_ttl)
    hourly = payload.get("hourly", {})
    times = hourly.get("time", [])
    rows = []
    for i, t in enumerate(times):
        row = {"time": t}
        for k in HOURLY:
            series = hourly.get(k)
            row[k] = series[i] if series and i < len(series) else None
        rows.append(row)
    daily = payload.get("daily", {})
    return {
        "source": {
            "name": "Open-Meteo Forecast API",
            "url": "https://open-meteo.com/",
            "kind": "forecast",
            "description": "Numerical weather model forecast (blend of national weather service models).",
            **meta,
        },
        "location": {"lat": payload.get("latitude"), "lon": payload.get("longitude"), "elevation": payload.get("elevation")},
        "timezone": payload.get("timezone"),
        "current": payload.get("current"),
        "hourly": rows,
        "daily": [
            {"date": d, "sunrise": sr, "sunset": ss}
            for d, sr, ss in zip(daily.get("time", []), daily.get("sunrise", []), daily.get("sunset", []))
        ],
    }
