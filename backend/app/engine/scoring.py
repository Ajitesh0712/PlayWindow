"""Component scoring functions. Each returns a value in 0–100 or ``None`` when the
input is missing (never a guessed value)."""
from __future__ import annotations

from .profiles import AIR_INTENSITY_EXPONENT, ActivityProfile

# CPCB National AQI breakpoints (India). The standard defines these for 24-hour
# averages; applying them to hourly model values gives an *indicative* sub-index
# only, and is labelled as such in the UI.
PM25_BREAKPOINTS = [(0, 30, 0, 50), (30, 60, 50, 100), (60, 90, 100, 200), (90, 120, 200, 300), (120, 250, 300, 400), (250, 500, 400, 500)]
PM10_BREAKPOINTS = [(0, 50, 0, 50), (50, 100, 50, 100), (100, 250, 100, 200), (250, 350, 200, 300), (350, 430, 300, 400), (430, 600, 400, 500)]

AQI_CATEGORIES = [
    (50, "Good"),
    (100, "Satisfactory"),
    (200, "Moderate"),
    (300, "Poor"),
    (400, "Very Poor"),
    (10_000, "Severe"),
]


def _sub_index(c: float, bps: list[tuple[float, float, float, float]]) -> float:
    for c_lo, c_hi, i_lo, i_hi in bps:
        if c <= c_hi:
            return i_lo + (i_hi - i_lo) * (c - c_lo) / (c_hi - c_lo)
    return 500.0


def indicative_naqi(pm25: float | None, pm10: float | None) -> float | None:
    subs = []
    if pm25 is not None:
        subs.append(_sub_index(max(pm25, 0), PM25_BREAKPOINTS))
    if pm10 is not None:
        subs.append(_sub_index(max(pm10, 0), PM10_BREAKPOINTS))
    return round(max(subs)) if subs else None


def aqi_category(aqi: float | None) -> str | None:
    if aqi is None:
        return None
    for limit, label in AQI_CATEGORIES:
        if aqi <= limit:
            return label
    return "Severe"


def _interp(x: float, pts: list[tuple[float, float]]) -> float:
    """Piecewise-linear interpolation over (x, y) points sorted by x."""
    if x <= pts[0][0]:
        return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return pts[-1][1]


# Indicative NAQI → suitability (before the intensity exponent).
AIR_CURVE = [(0, 100), (50, 100), (100, 80), (200, 45), (300, 20), (400, 6), (500, 0)]


def air_score(naqi: float | None, profile: ActivityProfile) -> float | None:
    if naqi is None:
        return None
    base = _interp(naqi, AIR_CURVE) / 100.0
    return round(100 * base ** AIR_INTENSITY_EXPONENT[profile.intensity], 1)


def temperature_score(feels_like: float | None, profile: ActivityProfile) -> float | None:
    if feels_like is None:
        return None
    lo, hi = profile.temp_ideal
    cold_pen, hot_pen = profile.temp_penalty_per_deg
    if feels_like < lo:
        s = 100 - (lo - feels_like) * cold_pen
    elif feels_like > hi:
        s = 100 - (feels_like - hi) * hot_pen
    else:
        s = 100
    return round(max(0.0, min(100.0, s)), 1)


def rain_score(prob_pct: float | None, precip_mm: float | None, profile: ActivityProfile) -> float | None:
    if prob_pct is None and precip_mm is None:
        return None
    s = 100.0
    if prob_pct is not None:
        s -= prob_pct * profile.rain_sensitivity
    if precip_mm is not None and precip_mm > 0:
        # Expected rainfall adds a further penalty (up to 40 pts at ≥4 mm/h).
        s -= min(precip_mm, 4.0) * 10 * profile.rain_sensitivity
    return round(max(0.0, min(100.0, s)), 1)


def humidity_score(rh: float | None, temp: float | None) -> float | None:
    if rh is None:
        return None
    # Comfortable 30–60 %. Very dry air is mildly penalised, humid air more so,
    # and humidity hurts more when it is warm (reduced sweat evaporation).
    if rh < 30:
        s = 100 - (30 - rh) * 1.0
    elif rh <= 60:
        s = 100
    else:
        s = 100 - (rh - 60) * 1.2
    if temp is not None and temp > 28 and rh > 50:
        s -= (temp - 28) * (rh - 50) * 0.08
    return round(max(0.0, min(100.0, s)), 1)


def wind_score(speed_kmh: float | None, gust_kmh: float | None, profile: ActivityProfile) -> float | None:
    if speed_kmh is None:
        return None
    effective = speed_kmh
    if gust_kmh is not None:
        effective = max(speed_kmh, gust_kmh * 0.7)
    if effective <= profile.wind_ideal_max:
        s = 100.0
    else:
        span = profile.wind_limit - profile.wind_ideal_max
        s = 100 - 100 * (effective - profile.wind_ideal_max) / span
    return round(max(0.0, min(100.0, s)), 1)


def visibility_score(vis_m: float | None, profile: ActivityProfile) -> float | None:
    if vis_m is None:
        return None
    ok = profile.visibility_ok_m
    if vis_m >= ok:
        return 100.0
    return round(max(0.0, 100 * vis_m / ok), 1)
