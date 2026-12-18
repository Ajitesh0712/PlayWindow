"""Synthetic demonstration data.

Used ONLY when the client explicitly asks for demo mode (e.g. when the live APIs
are unreachable). Every value produced here is flagged ``kind: "demo"`` and the UI
shows a prominent banner. Values are smooth, plausible-looking curves and do not
represent any real place or day.
"""
from __future__ import annotations

import math
from datetime import date, datetime, timedelta


def demo_series(lat: float, lon: float, start: date, days: int = 4) -> tuple[dict, dict]:
    seed = (abs(lat * 100) + abs(lon * 100)) % 7
    rows_w, rows_a = [], []
    for h in range(days * 24):
        t = datetime.combine(start, datetime.min.time()) + timedelta(hours=h)
        hod = t.hour
        diurnal = math.sin((hod - 9) / 24 * 2 * math.pi)
        temp = 17 + 7 * diurnal + seed * 0.3
        rh = 70 - 25 * diurnal
        wind = 6 + 5 * max(0, diurnal) + seed
        pm25 = 110 - 45 * diurnal + seed * 4
        rows_w.append({
            "time": t.strftime("%Y-%m-%dT%H:%M"),
            "temperature_2m": round(temp, 1), "apparent_temperature": round(temp - 1, 1),
            "relative_humidity_2m": round(rh), "wind_speed_10m": round(wind, 1), "wind_gusts_10m": round(wind * 1.6, 1),
            "precipitation_probability": 5 if hod < 15 else 15, "precipitation": 0.0,
            "visibility": 2500 + 3000 * max(0, diurnal), "uv_index": max(0, 4 * diurnal),
            "is_day": 1 if 7 <= hod < 18 else 0, "weather_code": 45 if hod < 9 else 1,
        })
        rows_a.append({"time": t.strftime("%Y-%m-%dT%H:%M"), "pm2_5": round(pm25, 1), "pm10": round(pm25 * 1.6, 1), "us_aqi": None})
    src = {"name": "Demonstration data", "kind": "demo", "cache": "demo", "fetched_at": None, "age_seconds": None,
           "description": "Synthetic values for demonstration only. Not real conditions."}
    weather = {"source": src, "hourly": rows_w, "current": None,
               "daily": [{"date": (start + timedelta(days=d)).isoformat(), "sunrise": f"{(start + timedelta(days=d)).isoformat()}T07:10", "sunset": f"{(start + timedelta(days=d)).isoformat()}T17:30"} for d in range(days)]}
    air = {"source": src, "hourly": rows_a, "current": None}
    return weather, air
