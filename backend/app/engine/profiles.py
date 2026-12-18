"""Activity scoring profiles.

Every number that shapes a recommendation lives here so it can be reviewed and
tuned in one place.

How the total score is built
----------------------------
    total = Σ (component_score_i × weight_i) / Σ weight_i      (over *available* components)

* Each component score is normalised to 0–100 (see ``scoring.py``).
* Weights below sum to 1.0 per activity. If a variable is missing for a slot (for
  example visibility), that component is dropped and the remaining weights are
  re-normalised. Missing data is never filled with an invented value; it is listed
  on the slot and lowers the *confidence* score instead.
* A daylight factor is applied afterwards for activities that need natural light.

These scores describe how *favourable* conditions are for an activity relative to
other windows. They are not health advice and do not mean an activity is
medically safe.
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class ActivityProfile:
    key: str
    label: str
    intensity: str  # "low" | "moderate" | "high" — affects how hard poor air quality is penalised
    weights: dict[str, float]
    # Comfortable feels-like temperature band (°C); score is 100 inside the band.
    temp_ideal: tuple[float, float]
    # Points lost per °C outside the band (cold side, hot side).
    temp_penalty_per_deg: tuple[float, float]
    # 0..1 — how strongly rain probability hurts (1 = a 100% chance gives 0 points).
    rain_sensitivity: float
    # Wind (km/h): full score up to ``wind_ideal_max``; zero at ``wind_limit``.
    wind_ideal_max: float
    wind_limit: float
    # Visibility (m) under which the visibility score begins to fall.
    visibility_ok_m: float = 5000
    needs_daylight: bool = False
    notes: list[str] = field(default_factory=list)


PROFILES: dict[str, ActivityProfile] = {
    "cricket": ActivityProfile(
        key="cricket", label="Cricket", intensity="moderate",
        weights={"air": 0.28, "temperature": 0.20, "rain": 0.30, "humidity": 0.10, "wind": 0.07, "visibility": 0.05},
        temp_ideal=(16, 30), temp_penalty_per_deg=(4, 5), rain_sensitivity=1.0,
        wind_ideal_max=20, wind_limit=45, visibility_ok_m=4000, needs_daylight=True,
        notes=["Rain stops play, so rain carries the largest weight.", "Needs daylight for ball visibility."],
    ),
    "running": ActivityProfile(
        key="running", label="Running", intensity="high",
        weights={"air": 0.40, "temperature": 0.25, "rain": 0.10, "humidity": 0.15, "wind": 0.07, "visibility": 0.03},
        temp_ideal=(8, 22), temp_penalty_per_deg=(3, 6), rain_sensitivity=0.5,
        wind_ideal_max=18, wind_limit=45,
        notes=["High breathing rate, so air quality carries the largest weight.", "Heat and humidity are penalised sharply."],
    ),
    "walking": ActivityProfile(
        key="walking", label="Walking", intensity="low",
        weights={"air": 0.35, "temperature": 0.25, "rain": 0.15, "humidity": 0.10, "wind": 0.10, "visibility": 0.05},
        temp_ideal=(12, 28), temp_penalty_per_deg=(3, 4), rain_sensitivity=0.45,
        wind_ideal_max=25, wind_limit=55,
        notes=["Light rain is tolerable, so rain matters less than for cricket."],
    ),
    "cycling": ActivityProfile(
        key="cycling", label="Cycling", intensity="high",
        weights={"air": 0.33, "temperature": 0.20, "rain": 0.17, "humidity": 0.08, "wind": 0.14, "visibility": 0.08},
        temp_ideal=(10, 26), temp_penalty_per_deg=(3, 5), rain_sensitivity=0.8,
        wind_ideal_max=15, wind_limit=40, visibility_ok_m=6000,
        notes=["Headwinds and wet roads matter more on a bike.", "Visibility matters for road safety."],
    ),
    "football": ActivityProfile(
        key="football", label="Football", intensity="high",
        weights={"air": 0.36, "temperature": 0.24, "rain": 0.18, "humidity": 0.12, "wind": 0.06, "visibility": 0.04},
        temp_ideal=(10, 26), temp_penalty_per_deg=(3, 6), rain_sensitivity=0.6,
        wind_ideal_max=22, wind_limit=50, needs_daylight=True,
        notes=["High-intensity sport: air quality and heat matter most."],
    ),
    "outdoor_gym": ActivityProfile(
        key="outdoor_gym", label="Outdoor gym", intensity="moderate",
        weights={"air": 0.36, "temperature": 0.24, "rain": 0.20, "humidity": 0.12, "wind": 0.05, "visibility": 0.03},
        temp_ideal=(12, 28), temp_penalty_per_deg=(3, 5), rain_sensitivity=0.75,
        wind_ideal_max=25, wind_limit=55,
        notes=["Wet equipment is unpleasant, so rain matters more than for walking."],
    ),
    "yoga": ActivityProfile(
        key="yoga", label="Yoga", intensity="low",
        weights={"air": 0.34, "temperature": 0.26, "rain": 0.20, "humidity": 0.08, "wind": 0.12, "visibility": 0.00},
        temp_ideal=(16, 28), temp_penalty_per_deg=(4, 4), rain_sensitivity=0.85,
        wind_ideal_max=12, wind_limit=35,
        notes=["Calm air and mild temperatures matter most; wind is penalised early."],
    ),
}

# Air-quality penalty multiplier by intensity: higher breathing rates → steeper penalty.
AIR_INTENSITY_EXPONENT = {"low": 1.0, "moderate": 1.15, "high": 1.3}

# Factor applied to the total when an activity needs daylight and part of the slot is dark.
DARKNESS_FACTOR = 0.6

DURATIONS = (1, 2, 3)

TIME_WINDOWS = {
    "morning": (6, 12),
    "afternoon": (12, 17),
    "evening": (17, 21),
}
