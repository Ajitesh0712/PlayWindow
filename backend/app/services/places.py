"""Parks, sports grounds, monitoring stations and location search."""
from __future__ import annotations

import time
from typing import Any

from ..config import settings
from .air_quality import get_cpcb_stations, haversine_km
from .http import UpstreamError, fetch_json_cached
from .reference_data import CURATED_PLACES, LOCALITIES, MONITORING_STATIONS, NCR_BBOX

OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]


# When every Overpass mirror fails, skip them for a few minutes so the curated
# fallback is returned quickly instead of waiting on timeouts again.
_OVERPASS_COOLDOWN_S = 300
_overpass_down_until = 0.0


def in_ncr(lat: float, lon: float) -> bool:
    return NCR_BBOX["south"] <= lat <= NCR_BBOX["north"] and NCR_BBOX["west"] <= lon <= NCR_BBOX["east"]


def _classify(tags: dict[str, str]) -> str:
    leisure = tags.get("leisure", "")
    if leisure in {"pitch", "sports_centre", "stadium", "track"}:
        return "sports"
    if leisure == "fitness_station":
        return "gym"
    return "park"


def get_places(lat: float, lon: float, radius_m: int = 3000) -> dict[str, Any]:
    radius_m = max(500, min(radius_m, 8000))
    # Round so nearby requests share a cache entry
    qlat, qlon = round(lat, 2), round(lon, 2)
    query = f"""
[out:json][timeout:{int(settings.overpass_timeout)}];
(
  nwr["leisure"="park"]["name"](around:{radius_m},{qlat},{qlon});
  nwr["leisure"~"^(pitch|sports_centre|stadium|track)$"]["name"](around:{radius_m},{qlat},{qlon});
  nwr["leisure"="fitness_station"](around:{radius_m},{qlat},{qlon});
);
out center 150;
"""
    global _overpass_down_until
    last_err = None
    endpoints = OVERPASS_ENDPOINTS if time.time() >= _overpass_down_until else []
    for endpoint in endpoints:
        try:
            payload, meta = fetch_json_cached(
                source="openstreetmap-overpass",
                url=endpoint,
                params=None,
                data={"data": query},
                method="POST",
                ttl=settings.places_ttl,
                timeout=settings.overpass_timeout,
            )
            # cache key includes endpoint; fine.
            places = []
            seen = set()
            for el in payload.get("elements", []):
                tags = el.get("tags", {})
                c = el.get("center") or {"lat": el.get("lat"), "lon": el.get("lon")}
                if c.get("lat") is None:
                    continue
                name = tags.get("name") or ("Outdoor gym" if tags.get("leisure") == "fitness_station" else None)
                if not name:
                    continue
                key = (name, round(c["lat"], 3), round(c["lon"], 3))
                if key in seen:
                    continue
                seen.add(key)
                places.append(
                    {
                        "id": f"osm-{el.get('type')}-{el.get('id')}",
                        "name": name,
                        "kind": _classify(tags),
                        "sport": tags.get("sport"),
                        "lat": c["lat"],
                        "lon": c["lon"],
                        "distance_km": round(haversine_km(lat, lon, c["lat"], c["lon"]), 2),
                    }
                )
            places.sort(key=lambda p: p["distance_km"])
            return {
                "source": {"name": "OpenStreetMap (Overpass API)", "kind": "map_data", "url": "https://www.openstreetmap.org/copyright", **meta},
                "places": places[:120],
            }
        except UpstreamError as exc:
            last_err = exc
            continue
    if endpoints:
        _overpass_down_until = time.time() + _OVERPASS_COOLDOWN_S
    # Fallback: curated list, clearly labelled
    places = [
        {**p, "sport": None, "distance_km": round(haversine_km(lat, lon, p["lat"], p["lon"]), 2)} for p in CURATED_PLACES
    ]
    places = [p for p in places if p["distance_km"] <= max(radius_m / 1000 * 3, 10)] or places
    places.sort(key=lambda p: p["distance_km"])
    return {
        "source": {
            "name": "PlayWindow curated list (fallback)",
            "kind": "curated_fallback",
            "note": f"OpenStreetMap Overpass was unavailable ({last_err.message if last_err else 'temporarily skipped after recent failures'}). Showing a small curated list of well-known NCR parks and grounds.",
        },
        "places": places,
    }


def get_stations(lat: float | None = None, lon: float | None = None) -> dict[str, Any]:
    cpcb = get_cpcb_stations()
    if cpcb["available"] and cpcb["stations"]:
        stations = [{**s, "has_reading": True, "coords_approximate": False} for s in cpcb["stations"]]
        source = cpcb["source"]
    else:
        stations = [
            {**s, "has_reading": False, "coords_approximate": True, "aqi": None, "pm25": None, "pm10": None, "observed_at": None}
            for s in MONITORING_STATIONS
        ]
        source = {
            "name": "Station locations (reference list)",
            "kind": "reference",
            "note": cpcb.get("reason", "Live CPCB readings unavailable."),
        }
    if lat is not None and lon is not None:
        for s in stations:
            s["distance_km"] = round(haversine_km(lat, lon, s["lat"], s["lon"]), 2)
        stations.sort(key=lambda s: s["distance_km"])
    return {"source": source, "live_readings": bool(cpcb["available"] and cpcb["stations"]), "stations": stations}


def search_locations(q: str) -> list[dict[str, Any]]:
    q = q.strip()
    if not q:
        return [{**l, "source": "curated"} for l in LOCALITIES[:8]]
    ql = q.lower()
    results = [
        {**l, "source": "curated"}
        for l in LOCALITIES + [{"name": p["name"], "area": "Park / ground", "lat": p["lat"], "lon": p["lon"]} for p in CURATED_PLACES]
        if ql in l["name"].lower() or ql in l["area"].lower()
    ]
    try:
        payload, _ = fetch_json_cached(
            source="open-meteo-geocoding",
            url="https://geocoding-api.open-meteo.com/v1/search",
            params={"name": q, "count": 20, "countryCode": "IN", "language": "en"},
            ttl=7 * 24 * 3600,
            timeout=10,
        )
        for r in payload.get("results", []) or []:
            if not in_ncr(r["latitude"], r["longitude"]):
                continue
            results.append(
                {
                    "name": r["name"],
                    "area": ", ".join(x for x in [r.get("admin2"), r.get("admin1")] if x),
                    "lat": r["latitude"],
                    "lon": r["longitude"],
                    "source": "open-meteo-geocoding",
                }
            )
    except UpstreamError:
        pass
    # de-dup
    seen, out = set(), []
    for r in results:
        k = (r["name"].lower(), round(r["lat"], 2), round(r["lon"], 2))
        if k in seen:
            continue
        seen.add(k)
        out.append(r)
    return out[:12]
