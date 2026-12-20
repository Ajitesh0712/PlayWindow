"""Recommendation engine: candidate slots → component scores → ranking → confidence.

No LLM is involved in any calculation here.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from statistics import mean
from typing import Any
from zoneinfo import ZoneInfo

from ..config import settings
from ..services import air_quality as aq_service
from ..services import places as places_service
from ..services import weather as weather_service
from .confidence import compute_confidence
from .demo import demo_series
from .explain import explain_slot, summarise
from .profiles import DARKNESS_FACTOR, PROFILES, TIME_WINDOWS, ActivityProfile
from .scoring import (
    air_score,
    aqi_category,
    humidity_score,
    indicative_naqi,
    rain_score,
    temperature_score,
    visibility_score,
    wind_score,
)

COMPONENT_LABELS = {
    "air": "Air quality",
    "temperature": "Temperature",
    "rain": "Rain",
    "humidity": "Humidity",
    "wind": "Wind",
    "visibility": "Visibility",
}


@dataclass
class Location:
    id: str
    name: str
    lat: float
    lon: float


def now_local() -> datetime:
    return datetime.now(ZoneInfo(settings.timezone)).replace(tzinfo=None)


def generate_slots(day: date, start_hour: int, end_hour: int, duration: int, now: datetime) -> list[tuple[datetime, datetime]]:
    """Overlapping slots starting every hour, fully inside [start_hour, end_hour].

    Slots that have already started are dropped.
    """
    slots = []
    for h in range(start_hour, end_hour - duration + 1):
        start = datetime.combine(day, datetime.min.time()) + timedelta(hours=h)
        end = start + timedelta(hours=duration)
        if start <= now:
            continue
        slots.append((start, end))
    return slots


def _avg(vals: list[Any]) -> float | None:
    v = [x for x in vals if x is not None]
    return round(mean(v), 1) if v else None


def _max(vals: list[Any]) -> float | None:
    v = [x for x in vals if x is not None]
    return max(v) if v else None


def _min(vals: list[Any]) -> float | None:
    v = [x for x in vals if x is not None]
    return min(v) if v else None


def _iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M")


def _fetch_location_data(loc: Location, days: int, demo: bool, day: date):
    if demo:
        return demo_series(loc.lat, loc.lon, now_local().date(), days=days)
    weather = weather_service.get_forecast(loc.lat, loc.lon, days=days)
    air = aq_service.get_model_air_quality(loc.lat, loc.lon, days=min(days, 5))
    return weather, air


def score_slot(
    *,
    profile: ActivityProfile,
    loc: Location,
    start: datetime,
    end: datetime,
    w_by_time: dict[str, dict],
    a_by_time: dict[str, dict],
    sun: dict[str, tuple[str, str]],
    station: dict[str, Any] | None,
    station_age_hours: float | None,
    weather_src: dict,
    air_src: dict,
    now: datetime,
    demo: bool,
) -> dict[str, Any] | None:
    hours = [start + timedelta(hours=i) for i in range(int((end - start).total_seconds() // 3600))]
    w_rows = [w_by_time.get(_iso(h)) for h in hours]
    a_rows = [a_by_time.get(_iso(h)) for h in hours]
    if all(r is None for r in w_rows):
        return None  # outside forecast range entirely
    w_rows = [r or {} for r in w_rows]
    a_rows = [r or {} for r in a_rows]

    temp = _avg([r.get("temperature_2m") for r in w_rows])
    feels = _avg([r.get("apparent_temperature") for r in w_rows])
    rh = _avg([r.get("relative_humidity_2m") for r in w_rows])
    wind = _avg([r.get("wind_speed_10m") for r in w_rows])
    gust = _max([r.get("wind_gusts_10m") for r in w_rows])
    rain_p = _max([r.get("precipitation_probability") for r in w_rows])
    precip = _max([r.get("precipitation") for r in w_rows])
    vis = _min([r.get("visibility") for r in w_rows])
    uv = _max([r.get("uv_index") for r in w_rows])
    pm25 = _avg([r.get("pm2_5") for r in a_rows])
    pm10 = _avg([r.get("pm10") for r in a_rows])
    us_aqi = _avg([r.get("us_aqi") for r in a_rows])
    naqi = indicative_naqi(pm25, pm10)

    # Daylight: check every hour of the slot against sunrise/sunset of its day.
    dark_hours = 0
    for h in hours:
        sr_ss = sun.get(h.date().isoformat())
        if sr_ss:
            sr, ss = datetime.fromisoformat(sr_ss[0]), datetime.fromisoformat(sr_ss[1])
            mid = h + timedelta(minutes=30)
            if not (sr <= mid <= ss):
                dark_hours += 1
    daylight = dark_hours == 0

    feels_used = feels if feels is not None else temp
    components_raw = {
        "air": (air_score(naqi, profile), {"pm25": pm25, "pm10": pm10, "naqi_indicative": naqi}),
        "temperature": (temperature_score(feels_used, profile), {"feels_like": feels_used, "ideal": list(profile.temp_ideal)}),
        "rain": (rain_score(rain_p, precip, profile), {"probability": rain_p, "precip_mm": precip}),
        "humidity": (humidity_score(rh, temp), {"humidity": rh}),
        "wind": (wind_score(wind, gust, profile), {"speed": wind, "gust": gust}),
        "visibility": (visibility_score(vis, profile), {"visibility_m": vis}),
    }
    missing = []
    missing_labels = {
        "air": "PM2.5 / PM10",
        "temperature": "temperature",
        "rain": "rain probability",
        "humidity": "humidity",
        "wind": "wind speed",
        "visibility": "visibility",
    }
    components = {}
    weight_sum = 0.0
    weighted = 0.0
    for key, (score, detail) in components_raw.items():
        w = profile.weights.get(key, 0.0)
        if score is None:
            if w > 0:
                missing.append(missing_labels[key])
            components[key] = {"label": COMPONENT_LABELS[key], "score": None, "weight": w, "detail": detail, "available": False}
            continue
        components[key] = {"label": COMPONENT_LABELS[key], "score": score, "weight": w, "detail": detail, "available": True}
        if w > 0:
            weight_sum += w
            weighted += score * w
    if weight_sum == 0:
        return None
    total = weighted / weight_sum
    for key, c in components.items():
        c["effective_weight"] = round(c["weight"] / weight_sum, 3) if c["available"] and c["weight"] > 0 else 0.0
        c["contribution"] = round((c["score"] or 0) * c["effective_weight"], 1) if c["available"] else 0.0

    flags = []
    if profile.needs_daylight and not daylight:
        total *= DARKNESS_FACTOR
        flags.append(f"Part of this slot is before sunrise or after sunset; {profile.label.lower()} needs daylight (score × {DARKNESS_FACTOR}).")
    elif not daylight:
        flags.append("Part of this slot is in darkness.")
    if naqi is not None and naqi > 300:
        flags.append("Indicative air-quality index is in the 'Very Poor' or worse range.")
    if uv is not None and uv >= 8:
        flags.append("Very high UV expected.")
    # Winter conditions worth calling out (informational; already reflected in the scores).
    if vis is not None and vis < 1000:
        flags.append(f"Fog or dense haze likely: visibility drops to {vis / 1000:.1f} km.")
    if feels_used is not None and feels_used < 8:
        flags.append(f"Cold: it feels like {feels_used:.0f}°C, so dress in warm layers.")

    hours_ahead = (start - now).total_seconds() / 3600
    station_age = station_age_hours
    confidence = compute_confidence(
        hours_ahead=hours_ahead,
        missing=missing,
        station=station,
        station_age_hours=station_age,
        weather_cache=weather_src.get("cache", "live"),
        air_cache=air_src.get("cache", "live"),
        demo=demo,
    )

    return {
        "id": f"{loc.id}-{start.strftime('%Y%m%d%H')}-{int((end - start).total_seconds() // 3600)}",
        "location_id": loc.id,
        "location_name": loc.name,
        "lat": loc.lat,
        "lon": loc.lon,
        "start": _iso(start),
        "end": _iso(end),
        "label": f"{start.strftime('%H:%M')}–{end.strftime('%H:%M')}",
        "score": round(total, 1),
        "components": components,
        "metrics": {
            "temperature": temp,
            "feels_like": feels,
            "humidity": rh,
            "wind_speed": wind,
            "wind_gust": gust,
            "rain_probability": rain_p,
            "precipitation_mm": precip,
            "visibility_m": vis,
            "uv_index": uv,
            "pm25": pm25,
            "pm10": pm10,
            "us_aqi_model": round(us_aqi) if us_aqi is not None else None,
            "naqi_indicative": naqi,
            "naqi_category": aqi_category(naqi),
        },
        "missing": missing,
        "daylight": daylight,
        "flags": flags,
        "hours_ahead": round(hours_ahead, 1),
        "confidence": confidence,
        "station": (
            {
                "name": station["name"],
                "distance_km": station["distance_km"],
                "has_reading": station.get("has_reading", False),
                "aqi": station.get("aqi"),
                "pm25": station.get("pm25"),
                "pm10": station.get("pm10"),
                "observed_at": station.get("observed_at"),
                "coords_approximate": station.get("coords_approximate", False),
            }
            if station
            else None
        ),
    }


def recommend(req: dict[str, Any]) -> dict[str, Any]:
    activity = req["activity"]
    profile = PROFILES[activity]
    duration = int(req["duration_hours"])
    day = date.fromisoformat(req["date"])
    window = req.get("time_window", {}) or {}
    preset = window.get("preset", "morning")
    if preset == "custom":
        start_hour, end_hour = int(window["start_hour"]), int(window["end_hour"])
    else:
        start_hour, end_hour = TIME_WINDOWS[preset]
    demo = bool(req.get("demo", False))
    now = now_local()
    days_needed = (day - now.date()).days + 1
    if days_needed < 1:
        raise ValueError("The selected date is in the past.")
    if days_needed > 5:
        raise ValueError("Forecasts are only reliable for the next 5 days. Please choose an earlier date.")
    if end_hour - start_hour < duration:
        raise ValueError("The preferred time range is shorter than the activity duration.")

    locations = [
        Location(id=l.get("id") or f"loc{i + 1}", name=l.get("name") or f"Location {i + 1}", lat=float(l["lat"]), lon=float(l["lon"]))
        for i, l in enumerate(req["locations"][:3])
    ]

    slot_bounds = generate_slots(day, start_hour, end_hour, duration, now)
    if not slot_bounds:
        raise ValueError("All slots in this time range have already passed. Pick a later time or another day.")

    station_info = places_service.get_stations() if not demo else {"stations": [], "live_readings": False, "source": {}}
    live_stations = [s for s in station_info["stations"] if s.get("has_reading")]
    ref_stations = station_info["stations"]

    all_slots: list[dict[str, Any]] = []
    sources: dict[str, Any] = {}
    location_out = []
    errors = []
    def _safe_fetch(loc: Location):
        try:
            return _fetch_location_data(loc, days_needed, demo, day), None
        except Exception as exc:  # UpstreamError or parse failures
            return None, exc

    # Fetch every location concurrently (I/O bound) to stay well inside API Gateway's timeout.
    with ThreadPoolExecutor(max_workers=max(1, len(locations))) as pool:
        fetched = list(pool.map(_safe_fetch, locations))

    for loc, (data, exc) in zip(locations, fetched):
        if exc is not None or data is None:
            errors.append({"location_id": loc.id, "location_name": loc.name, "error": str(exc)})
            continue
        weather, air = data
        sources["weather"] = weather["source"]
        sources["air_quality"] = air["source"]
        w_by_time = {r["time"]: r for r in weather["hourly"]}
        a_by_time = {r["time"]: r for r in air["hourly"]}
        sun = {d["date"]: (d["sunrise"], d["sunset"]) for d in weather.get("daily", [])}

        station = aq_service.nearest_station(loc.lat, loc.lon, live_stations) if live_stations else None
        if station is None and ref_stations:
            station = aq_service.nearest_station(loc.lat, loc.lon, ref_stations)
        station_age = None
        if station and station.get("observed_at"):
            obs = datetime.fromisoformat(station["observed_at"]).replace(tzinfo=None)
            station_age = round((now - obs).total_seconds() / 3600, 1)

        loc_slots = []
        for start, end in slot_bounds:
            s = score_slot(
                profile=profile, loc=loc, start=start, end=end, w_by_time=w_by_time, a_by_time=a_by_time, sun=sun,
                station=station, station_age_hours=station_age, weather_src=weather["source"], air_src=air["source"],
                now=now, demo=demo,
            )
            if s:
                loc_slots.append(s)
        all_slots.extend(loc_slots)
        best = max(loc_slots, key=lambda s: s["score"]) if loc_slots else None
        location_out.append(
            {
                "id": loc.id,
                "name": loc.name,
                "lat": loc.lat,
                "lon": loc.lon,
                "best_slot_id": best["id"] if best else None,
                "best_score": best["score"] if best else None,
                "average_score": round(mean(s["score"] for s in loc_slots), 1) if loc_slots else None,
                "slot_count": len(loc_slots),
                "station": loc_slots[0]["station"] if loc_slots else None,
                "model_grid": {"lat": air.get("location", {}).get("lat"), "lon": air.get("location", {}).get("lon")},
            }
        )

    if not all_slots:
        detail = "; ".join(f"{e['location_name']}: {e['error']}" for e in errors) or "No forecast data covers the selected window."
        raise RuntimeError(detail)

    # Rank: score desc, tie-break on confidence then earlier start.
    all_slots.sort(key=lambda s: (-s["score"], -s["confidence"]["score"], s["start"]))
    for i, s in enumerate(all_slots, start=1):
        s["rank"] = i
    for s in all_slots:
        s["explanation"] = explain_slot(s, all_slots, profile, len(locations) > 1)

    location_out.sort(key=lambda l: -(l["best_score"] or -1))
    result = {
        "request": {
            "activity": activity,
            "activity_label": profile.label,
            "duration_hours": duration,
            "date": day.isoformat(),
            "time_window": {"preset": preset, "start_hour": start_hour, "end_hour": end_hour},
            "demo": demo,
        },
        "generated_at": now.strftime("%Y-%m-%dT%H:%M:%S"),
        "timezone": settings.timezone,
        "profile": {
            "weights": profile.weights,
            "temp_ideal": list(profile.temp_ideal),
            "notes": profile.notes,
            "needs_daylight": profile.needs_daylight,
            "intensity": profile.intensity,
        },
        "top": all_slots[:3],
        "slots": all_slots,
        "locations": location_out,
        "sources": sources,
        "stations_live": bool(live_stations),
        "stations_note": station_info.get("source", {}).get("note"),
        "errors": errors,
        "disclaimer": "Suitability scores compare conditions between time windows. They are not medical or safety advice.",
    }
    result["summary"] = summarise(result, profile)
    return result
