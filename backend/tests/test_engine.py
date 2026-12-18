from datetime import date, datetime

from app.engine.confidence import compute_confidence
from app.engine.profiles import PROFILES
from app.engine.recommender import generate_slots
from app.engine.scoring import (
    air_score, humidity_score, indicative_naqi, rain_score, temperature_score, wind_score,
)


def test_slots_overlap_and_fit_window():
    now = datetime(2026, 1, 1, 0, 0)
    slots = generate_slots(date(2026, 1, 1), 8, 16, 2, now)
    labels = [(s.hour, e.hour) for s, e in slots]
    assert labels == [(8, 10), (9, 11), (10, 12), (11, 13), (12, 14), (13, 15), (14, 16)]


def test_past_slots_dropped():
    now = datetime(2026, 1, 1, 9, 30)
    slots = generate_slots(date(2026, 1, 1), 8, 12, 1, now)
    assert [s.hour for s, _ in slots] == [10, 11]


def test_missing_inputs_return_none():
    p = PROFILES["running"]
    assert air_score(None, p) is None
    assert temperature_score(None, p) is None
    assert rain_score(None, None, p) is None
    assert humidity_score(None, 20) is None
    assert wind_score(None, None, p) is None


def test_naqi_breakpoints():
    assert indicative_naqi(30, None) == 50
    assert indicative_naqi(60, 50) == 100
    assert indicative_naqi(None, None) is None


def test_rain_hurts_cricket_more_than_walking():
    assert rain_score(60, 0, PROFILES["cricket"]) < rain_score(60, 0, PROFILES["walking"])


def test_air_hurts_running_more_than_walking():
    assert air_score(250, PROFILES["running"]) < air_score(250, PROFILES["walking"])


def test_temperature_band():
    p = PROFILES["running"]
    assert temperature_score(15, p) == 100
    assert temperature_score(35, p) < temperature_score(25, p)


def test_confidence_drops_with_missing_and_horizon():
    base = dict(station=None, station_age_hours=None, weather_cache="live", air_cache="live", demo=False)
    near = compute_confidence(hours_ahead=2, missing=[], **base)
    far = compute_confidence(hours_ahead=70, missing=["visibility"], **base)
    assert far["score"] < near["score"]


def test_demo_confidence_capped():
    c = compute_confidence(hours_ahead=1, missing=[], station=None, station_age_hours=None,
                           weather_cache="live", air_cache="live", demo=True)
    assert c["score"] <= 20 and c["level"] == "Low"
