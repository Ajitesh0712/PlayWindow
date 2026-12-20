"""Air-quality data.

Two sources, kept strictly separate:

1. **Open-Meteo Air Quality API** — CAMS global atmospheric-composition *model*
   forecast (~0.4° / ~40 km grid over India). Gives hourly PM2.5 / PM10 and a
   US-EPA style AQI. Always available, but it is a coarse model, not a station.
2. **CPCB real-time station observations** via the data.gov.in open data API.
   Requires ``DATA_GOV_IN_API_KEY``. Values are CPCB-published pollutant
   sub-indices / concentrations from CAAQMS monitoring stations.

We never copy a station's reading onto another place. We only report the nearest
station and its distance so users can judge how representative it is.
"""
from __future__ import annotations

import math
from datetime import datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from ..config import settings
from .http import UpstreamError, fetch_json_cached

AQ_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
AQ_HOURLY = ["pm2_5", "pm10", "us_aqi", "carbon_monoxide", "nitrogen_dioxide", "ozone"]


def _date_range(days: int, cap: int) -> dict[str, str]:
    """Explicit local start/end dates, so cached responses are tied to the calendar
    day they cover (a "next N days" request made before midnight must not be reused after it)."""
    today = datetime.now(ZoneInfo(settings.timezone)).date()
    n = max(1, min(days, cap))
    return {"start_date": today.isoformat(), "end_date": (today + timedelta(days=n - 1)).isoformat()}


def get_model_air_quality(lat: float, lon: float, days: int = 4) -> dict[str, Any]:
    params = {
        "latitude": round(lat, 3),
        "longitude": round(lon, 3),
        "hourly": ",".join(AQ_HOURLY),
        "current": "pm2_5,pm10,us_aqi",
        "timezone": settings.timezone,
        **_date_range(days, 5),
    }
    payload, meta = fetch_json_cached(source="open-meteo-air-quality", url=AQ_URL, params=params, ttl=settings.air_ttl)
    hourly = payload.get("hourly", {})
    rows = []
    for i, t in enumerate(hourly.get("time", [])):
        row = {"time": t}
        for k in AQ_HOURLY:
            s = hourly.get(k)
            row[k] = s[i] if s and i < len(s) else None
        rows.append(row)
    return {
        "source": {
            "name": "Open-Meteo Air Quality API (CAMS global model)",
            "url": "https://open-meteo.com/en/docs/air-quality-api",
            "kind": "model_forecast",
            "resolution_km": 40,
            "description": "Copernicus CAMS global model forecast on a ~40 km grid. Not a ground observation; local conditions can differ substantially.",
            **meta,
        },
        "location": {"lat": payload.get("latitude"), "lon": payload.get("longitude")},
        "current": payload.get("current"),
        "hourly": rows,
    }


# ---------------------------------------------------------------------------
# CPCB station observations (optional)
# ---------------------------------------------------------------------------

def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


NCR_STATES = {"Delhi", "Haryana", "Uttar_Pradesh", "Uttar Pradesh"}


def _parse_cpcb_time(s: str | None) -> str | None:
    if not s:
        return None
    for fmt in ("%d-%m-%Y %H:%M:%S", "%Y-%m-%d %H:%M:%S", "%d-%m-%Y %H:%M"):
        try:
            return datetime.strptime(s, fmt).replace(tzinfo=ZoneInfo(settings.timezone)).isoformat()
        except ValueError:
            continue
    return None


def _num(v: Any) -> float | None:
    try:
        if v in (None, "", "NA"):
            return None
        return float(v)
    except (TypeError, ValueError):
        return None


def get_cpcb_stations() -> dict[str, Any]:
    """Return CPCB station observations for Delhi NCR, or an 'unavailable' record.

    The data.gov.in resource returns one row per (station, pollutant). We pivot it
    into one record per station.
    """
    if not settings.data_gov_in_api_key:
        return {
            "available": False,
            "reason": "CPCB live readings need a free data.gov.in API key (DATA_GOV_IN_API_KEY). Showing station locations only.",
            "stations": [],
        }
    url = f"https://api.data.gov.in/resource/{settings.cpcb_resource_id}"
    stations: dict[str, dict[str, Any]] = {}
    meta: dict[str, Any] = {}
    try:
        for state in ("Delhi", "Haryana", "Uttar_Pradesh"):
            params = {
                "api-key": settings.data_gov_in_api_key,
                "format": "json",
                "limit": 1000,
                "filters[state]": state,
            }
            payload, meta = fetch_json_cached(source="cpcb-data.gov.in", url=url, params=params, ttl=settings.cpcb_ttl)
            for rec in payload.get("records", []):
                lat, lon = _num(rec.get("latitude")), _num(rec.get("longitude"))
                if lat is None or lon is None:
                    continue
                # Keep only NCR-ish bounding box
                if not (27.9 <= lat <= 29.2 and 76.6 <= lon <= 77.8):
                    continue
                name = rec.get("station") or "Unknown station"
                st = stations.setdefault(
                    name,
                    {
                        "id": name,
                        "name": name,
                        "city": rec.get("city"),
                        "state": rec.get("state"),
                        "lat": lat,
                        "lon": lon,
                        "observed_at": _parse_cpcb_time(rec.get("last_update")),
                        "pollutants": {},
                    },
                )
                pid = (rec.get("pollutant_id") or "").upper().replace(".", "")
                st["pollutants"][pid] = {
                    "avg": _num(rec.get("avg_value") or rec.get("pollutant_avg")),
                    "min": _num(rec.get("min_value") or rec.get("pollutant_min")),
                    "max": _num(rec.get("max_value") or rec.get("pollutant_max")),
                }
    except UpstreamError as exc:
        return {"available": False, "reason": f"CPCB feed unavailable: {exc.message}", "stations": []}

    out = list(stations.values())
    for st in out:
        # CPCB's feed reports pollutant sub-index values; the station AQI is the max sub-index
        subs = [v["avg"] for v in st["pollutants"].values() if v.get("avg") is not None]
        st["aqi"] = max(subs) if subs else None
        st["pm25"] = st["pollutants"].get("PM25", {}).get("avg")
        st["pm10"] = st["pollutants"].get("PM10", {}).get("avg")
    return {
        "available": True,
        "source": {
            "name": "CPCB real-time AQI (via data.gov.in)",
            "url": "https://airquality.cpcb.gov.in/",
            "kind": "observation",
            "note": "Values are CPCB-published pollutant sub-index averages per station.",
            **meta,
        },
        "stations": out,
    }


def nearest_station(lat: float, lon: float, stations: list[dict[str, Any]]) -> dict[str, Any] | None:
    best = None
    for st in stations:
        d = haversine_km(lat, lon, st["lat"], st["lon"])
        if best is None or d < best["distance_km"]:
            best = {**st, "distance_km": round(d, 2)}
    return best
