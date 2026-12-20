"""PlayWindow API (FastAPI).

Runs locally with uvicorn and on AWS Lambda behind API Gateway through Mangum
(see ``lambda_handler.py``). Each route is a thin wrapper around a service module,
so individual routes can later be split into separate Lambda functions.
"""
from __future__ import annotations

import logging
from datetime import date
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.responses import FileResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import BaseModel, Field, field_validator

from .config import settings
from .engine import explain as explain_engine
from .engine.profiles import PROFILES, TIME_WINDOWS
from .engine.recommender import recommend
from .engine.scoring import aqi_category, indicative_naqi
from .services import air_quality, archive, auth, bedrock, places, plans_store, weather
from .services.http import UpstreamError

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")

app = FastAPI(title="PlayWindow API", version="0.1.0", description="Find your best window to go outdoors.")
app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_methods=["*"],
    allow_headers=["*"],
)


def _upstream(exc: UpstreamError):
    raise HTTPException(status_code=502, detail={"error": "upstream_unavailable", "source": exc.source, "message": exc.message})


def _check_coords(lat: float, lon: float):
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise HTTPException(400, "Invalid coordinates")


# ---------------------------------------------------------------------------
# Meta
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "runtime": {
            "platform": "aws-lambda" if settings.running_on_lambda else "local",
            "region": settings.aws_region if settings.running_on_lambda else None,
        },
        "integrations": {
            "bedrock": bedrock.is_configured(),
            "bedrock_model": (settings.bedrock_model_id or bedrock.DEFAULT_MODEL_ID) if bedrock.is_configured() else None,
            "cognito": auth.cognito_enabled(),
            "cpcb_live": bool(settings.data_gov_in_api_key),
            "plans_backend": plans_store.backend_name(),
            "s3_archive": bool(settings.archive_bucket),
        },
    }


@app.get("/api/activities")
def activities():
    return {
        "activities": [
            {
                "key": p.key,
                "label": p.label,
                "intensity": p.intensity,
                "weights": p.weights,
                "temp_ideal": p.temp_ideal,
                "needs_daylight": p.needs_daylight,
                "notes": p.notes,
            }
            for p in PROFILES.values()
        ],
        "time_windows": {k: {"start_hour": v[0], "end_hour": v[1]} for k, v in TIME_WINDOWS.items()},
    }


# ---------------------------------------------------------------------------
# Environmental data
# ---------------------------------------------------------------------------

@app.get("/api/weather")
def get_weather(
    lat: float = Query(..., description="Latitude"),
    lon: float = Query(..., description="Longitude"),
    days: int = Query(2, ge=1, le=7),
    start: str | None = Query(None, description="Optional ISO start time filter, e.g. 2026-12-18T06:00"),
    end: str | None = Query(None, description="Optional ISO end time filter"),
):
    _check_coords(lat, lon)
    try:
        data = weather.get_forecast(lat, lon, days)
    except UpstreamError as exc:
        _upstream(exc)
    if start or end:
        data["hourly"] = [r for r in data["hourly"] if (not start or r["time"] >= start) and (not end or r["time"] < end)]
    return data


@app.get("/api/air-quality")
def get_air_quality(
    lat: float = Query(...),
    lon: float = Query(...),
    days: int = Query(2, ge=1, le=5),
):
    _check_coords(lat, lon)
    try:
        model = air_quality.get_model_air_quality(lat, lon, days)
    except UpstreamError as exc:
        _upstream(exc)
    cur = model.get("current") or {}
    model["current_indicative_naqi"] = indicative_naqi(cur.get("pm2_5"), cur.get("pm10"))
    model["current_naqi_category"] = aqi_category(model["current_indicative_naqi"])
    stations = places.get_stations(lat, lon)
    nearest = stations["stations"][0] if stations["stations"] else None
    return {
        "model": model,
        "nearest_station": nearest,
        "stations_live": stations["live_readings"],
        "stations_source": stations["source"],
    }


@app.get("/api/locations")
def get_locations(
    lat: float = Query(28.6139),
    lon: float = Query(77.2090),
    radius_m: int = Query(3000, ge=500, le=8000),
    include: str = Query("places,stations"),
):
    _check_coords(lat, lon)
    out: dict = {"center": {"lat": lat, "lon": lon}, "in_ncr": places.in_ncr(lat, lon)}
    parts = {p.strip() for p in include.split(",")}
    if "places" in parts:
        out["places"] = places.get_places(lat, lon, radius_m)
    if "stations" in parts:
        out["stations"] = places.get_stations(lat, lon)
    return out


@app.get("/api/geocode")
def geocode(q: str = Query("", max_length=80)):
    return {"results": places.search_locations(q), "note": "Search is limited to Delhi NCR."}


# ---------------------------------------------------------------------------
# Recommendations & explanations
# ---------------------------------------------------------------------------

class LocationIn(BaseModel):
    id: str | None = None
    name: str = Field(..., max_length=120)
    lat: float
    lon: float


class TimeWindowIn(BaseModel):
    preset: Literal["morning", "afternoon", "evening", "custom"] = "morning"
    start_hour: int | None = Field(None, ge=0, le=23)
    end_hour: int | None = Field(None, ge=1, le=24)


class RecommendationIn(BaseModel):
    activity: str
    duration_hours: Literal[1, 2, 3]
    date: date
    time_window: TimeWindowIn
    locations: list[LocationIn] = Field(..., min_length=1, max_length=3)
    demo: bool = False

    @field_validator("activity")
    @classmethod
    def _activity(cls, v: str) -> str:
        if v not in PROFILES:
            raise ValueError(f"Unknown activity '{v}'. Choose one of: {', '.join(PROFILES)}")
        return v


@app.post("/api/recommendations")
def post_recommendations(body: RecommendationIn):
    tw = body.time_window
    if tw.preset == "custom" and (tw.start_hour is None or tw.end_hour is None or tw.end_hour <= tw.start_hour):
        raise HTTPException(422, "Custom time range needs a start hour before the end hour.")
    req = body.model_dump()
    req["date"] = body.date.isoformat()
    try:
        result = recommend(req)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    except RuntimeError as exc:
        raise HTTPException(502, {"error": "upstream_unavailable", "message": str(exc), "demo_available": True})
    if not body.demo:
        for loc in body.locations:
            archive.archive("recommendation-input", loc.lat, loc.lon, {"request": req, "top": result["top"]})
    return result


class ExplanationIn(BaseModel):
    recommendation: dict
    mode: Literal["auto", "ai", "deterministic"] = "auto"


@app.post("/api/explanations")
def post_explanations(body: ExplanationIn):
    rec = body.recommendation
    if not rec.get("slots"):
        raise HTTPException(422, "Recommendation payload must include 'slots'.")
    prof = PROFILES.get(rec.get("request", {}).get("activity", ""))
    if prof is None:
        raise HTTPException(422, "Recommendation payload has an unknown activity.")
    deterministic = explain_engine.detailed_explanation(rec, prof)
    if body.mode != "deterministic":
        text = bedrock.explain(rec)
        if text:
            return {"explanation": text, "generator": "amazon-bedrock", "model": settings.bedrock_model_id or bedrock.DEFAULT_MODEL_ID}
    note = None
    if body.mode != "deterministic":
        note = (
            "Amazon Bedrock is not configured, so this explanation was generated by PlayWindow's rule-based explainer."
            if not bedrock.is_configured()
            else "Amazon Bedrock did not respond, so this explanation was generated by the rule-based explainer."
        )
    return {"explanation": deterministic, "generator": "deterministic", "note": note}


# ---------------------------------------------------------------------------
# Saved plans
# ---------------------------------------------------------------------------

class PlanIn(BaseModel):
    activity: str
    activity_label: str | None = None
    duration_hours: int
    location: LocationIn
    slot: dict
    note: str | None = Field(None, max_length=500)
    demo: bool = False


def _uid(authorization: str | None, x_user_id: str | None, x_id_token: str | None = None) -> str:
    return auth.resolve_user(_bearer(authorization, x_id_token), x_user_id)["user_id"]


def _bearer(authorization: str | None, x_id_token: str | None) -> str | None:
    # The web app sends the Cognito ID token as X-Id-Token (forwarded by CloudFront);
    # a standard Authorization: Bearer header works too.
    return authorization or (f"Bearer {x_id_token}" if x_id_token else None)


@app.get("/api/me")
def me(authorization: str | None = Header(None), x_user_id: str | None = Header(None), x_id_token: str | None = Header(None)):
    u = auth.resolve_user(_bearer(authorization, x_id_token), x_user_id)
    return {"signed_in": u["signed_in"], "email": u["email"]}


@app.get("/api/plans")
def get_plans(authorization: str | None = Header(None), x_user_id: str | None = Header(None), x_id_token: str | None = Header(None)):
    return {"plans": plans_store.list_plans(_uid(authorization, x_user_id, x_id_token)), "backend": plans_store.backend_name()}


@app.post("/api/plans", status_code=201)
def post_plan(body: PlanIn, authorization: str | None = Header(None), x_user_id: str | None = Header(None), x_id_token: str | None = Header(None)):
    return plans_store.create_plan(_uid(authorization, x_user_id, x_id_token), body.model_dump())


@app.delete("/api/plans/{plan_id}", status_code=204)
def delete_plan(plan_id: str, authorization: str | None = Header(None), x_user_id: str | None = Header(None), x_id_token: str | None = Header(None)):
    if not plans_store.delete_plan(_uid(authorization, x_user_id, x_id_token), plan_id):
        raise HTTPException(404, "Plan not found")
    return None


# ---------------------------------------------------------------------------
# Website (when the built React app is bundled next to the API, e.g. on Lambda)
# ---------------------------------------------------------------------------

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"


@app.get("/config.json", include_in_schema=False)
def runtime_config():
    """Public runtime config for the web app (user pool ids are not secrets)."""
    cfg: dict = {"aws": {"region": settings.aws_region}}
    if auth.cognito_enabled():
        cfg["cognito"] = {"userPoolId": settings.cognito_user_pool_id, "userPoolClientId": settings.cognito_client_id}
    return JSONResponse(cfg, headers={"Cache-Control": "no-cache"})


if STATIC_DIR.is_dir():

    @app.get("/{path:path}", include_in_schema=False)
    def website(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "Not found")
        target = (STATIC_DIR / path).resolve()
        if path and target.is_file() and STATIC_DIR in target.parents:
            cache = "public, max-age=31536000, immutable" if path.startswith("assets/") else "public, max-age=300"
            return FileResponse(target, headers={"Cache-Control": cache})
        # Client-side routes (/plan, /results, …) get the app shell.
        return FileResponse(STATIC_DIR / "index.html", headers={"Cache-Control": "no-cache"})
