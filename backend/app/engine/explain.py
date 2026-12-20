"""Deterministic explanation generator.

Produces plain-language reasons from the already-calculated numbers. Used on its
own when Amazon Bedrock is not configured, and as the fallback if Bedrock fails.
"""
from __future__ import annotations

from statistics import mean
from typing import Any

from .profiles import ActivityProfile


def _fmt(v: float | None, unit: str = "", digits: int = 0) -> str:
    if v is None:
        return "n/a"
    return f"{v:.{digits}f}{unit}"


def _metric_avg(all_slots: list[dict[str, Any]], key: str) -> float | None:
    vals = [s["metrics"][key] for s in all_slots if s["metrics"].get(key) is not None]
    return mean(vals) if vals else None


def _reason(key: str, slot: dict[str, Any], profile: ActivityProfile, better: bool, all_slots: list[dict[str, Any]]) -> str:
    """Describe one component relative to the other candidate windows."""
    m = slot["metrics"]
    if key == "air":
        avg = _metric_avg(all_slots, "pm25")
        rel = ""
        if avg is not None and m["pm25"] is not None:
            rel = f", {'lower' if m['pm25'] < avg else 'higher'} than the {avg:.0f} µg/m³ average across windows"
        return f"PM2.5 is {_fmt(m['pm25'], ' µg/m³')}{rel} (indicative index {_fmt(m['naqi_indicative'])}, {m['naqi_category'] or 'n/a'})"
    if key == "temperature":
        lo, hi = profile.temp_ideal
        fl = m["feels_like"] if m["feels_like"] is not None else m["temperature"]
        if fl is None:
            return "temperature data is unavailable"
        if lo <= fl <= hi:
            return f"it feels like {fl:.0f}°C, inside the {lo:.0f}–{hi:.0f}°C comfort band for {profile.label.lower()}"
        side = "below" if fl < lo else "above"
        if better:
            return f"it feels like {fl:.0f}°C, closer to the {lo:.0f}–{hi:.0f}°C comfort band than most windows"
        return f"it feels like {fl:.0f}°C, {side} the {lo:.0f}–{hi:.0f}°C comfort band"
    if key == "rain":
        return f"rain chance peaks at {_fmt(m['rain_probability'], '%')}"
    if key == "humidity":
        return f"humidity is {'lower' if better else 'higher'} at {_fmt(m['humidity'], '%')}"
    if key == "wind":
        return f"wind is {'calmer' if better else 'stronger'} at {_fmt(m['wind_speed'], ' km/h')}"
    if key == "visibility":
        vis = m["visibility_m"]
        return f"visibility is {'better' if better else 'lower'} at {_fmt(vis / 1000 if vis is not None else None, ' km', 1)}"
    return key


def _absolute(key: str, slot: dict[str, Any]) -> str:
    m = slot["metrics"]
    if key == "visibility":
        vis = m["visibility_m"]
        return f"visibility is only {_fmt(vis / 1000 if vis is not None else None, ' km', 1)}"
    if key == "humidity":
        return f"humidity is {_fmt(m['humidity'], '%')}"
    if key == "wind":
        return f"wind is {_fmt(m['wind_speed'], ' km/h')}"
    if key == "rain":
        return f"rain chance is {_fmt(m['rain_probability'], '%')}"
    if key == "air":
        return f"PM2.5 is {_fmt(m['pm25'], ' µg/m³')} (indicative index {_fmt(m['naqi_indicative'])}, {m['naqi_category'] or 'n/a'})"
    fl = m["feels_like"] if m["feels_like"] is not None else m["temperature"]
    return f"it feels like {_fmt(fl, '°C')}"


def explain_slot(slot: dict[str, Any], all_slots: list[dict[str, Any]], profile: ActivityProfile, multi_location: bool) -> str:
    n = len(all_slots)
    comps = {k: c for k, c in slot["components"].items() if c["available"] and c["weight"] > 0}
    # Compare each component's score against the average of all candidate slots.
    deltas = {}
    for k, c in comps.items():
        others = [s["components"][k]["score"] for s in all_slots if s["components"][k]["available"]]
        avg = mean(others) if others else c["score"]
        deltas[k] = (c["score"] - avg) * c["effective_weight"]
    strengths = sorted((k for k in deltas if deltas[k] > 0.4), key=lambda k: -deltas[k])[:2]
    weaknesses = sorted((k for k in deltas if deltas[k] < -0.4), key=lambda k: deltas[k])[:2]
    # Absolute weak spots (low component score even if typical for the day)
    low_abs = sorted((k for k, c in comps.items() if c["score"] < 50 and k not in weaknesses and k not in strengths), key=lambda k: comps[k]["score"])[:1]

    where = f" at {slot['location_name']}" if multi_location else ""
    parts = [f"Ranked #{slot['rank']} of {n}{where} with {slot['score']:.0f}/100."]
    if strengths:
        parts.append("Better than most windows because " + "; ".join(_reason(k, slot, profile, True, all_slots) for k in strengths) + ".")
    if weaknesses:
        parts.append("Held back because " + "; ".join(_reason(k, slot, profile, False, all_slots) for k in weaknesses) + ".")
    if low_abs:
        k = low_abs[0]
        parts.append(f"{comps[k]['label']} is weak in every window here: {_absolute(k, slot)}.")
    if not strengths and not weaknesses and not low_abs:
        parts.append("Conditions are close to the average of the other windows.")
    if not slot["daylight"] and profile.needs_daylight:
        parts.append("Part of the slot is outside daylight hours, which lowers the score.")
    for f in slot["flags"][:1]:
        # Daylight is described above; fog and cold are shown as separate notices in the UI.
        if not any(w in f for w in ("daylight", "sunrise", "darkness", "Fog", "Cold")):
            parts.append(f)
    if slot["missing"]:
        parts.append("Not scored (data unavailable): " + ", ".join(slot["missing"]) + ".")
    return " ".join(parts)


def summarise(result: dict[str, Any], profile: ActivityProfile) -> str:
    slots = result["slots"]
    best = slots[0]
    worst = slots[-1]
    parts = [
        f"Best window for {profile.label.lower()} is {best['label']}"
        + (f" at {best['location_name']}" if len(result["locations"]) > 1 else "")
        + f" ({best['score']:.0f}/100)."
    ]
    if len(slots) > 1:
        gap = best["score"] - worst["score"]
        if gap < 5:
            parts.append(f"All {len(slots)} windows score within {gap:.0f} points, so timing makes little difference.")
        else:
            parts.append(f"The weakest window ({worst['label']}) scores {worst['score']:.0f}, a {gap:.0f}-point spread.")
    locs = [l for l in result["locations"] if l["best_score"] is not None]
    if len(locs) > 1:
        diff = locs[0]["best_score"] - locs[-1]["best_score"]
        if diff < 3:
            parts.append("The compared locations are very similar; the air-quality model grid is coarse (~40 km), so nearby places often share values.")
        else:
            parts.append(f"{locs[0]['name']} leads {locs[-1]['name']} by {diff:.0f} points at their best windows.")
    naqis = [s["metrics"]["naqi_indicative"] for s in slots if s["metrics"]["naqi_indicative"] is not None]
    if naqis and min(naqis) > 200:
        parts.append("Air quality is Poor or worse in every window considered, so even the top pick has a low air-quality score; consider a lighter or indoor alternative.")
    parts.append(f"Data confidence for the top pick is {best['confidence']['level'].lower()} ({best['confidence']['score']}/100).")
    return " ".join(parts)


def detailed_explanation(result: dict[str, Any], profile: ActivityProfile) -> str:
    """A fuller rule-based narrative used when no AI model is available."""
    slots = result["slots"]
    if not slots:
        return "No windows could be scored."
    best = slots[0]
    parts = [summarise(result, profile)]
    if len(slots) > 1:
        runner = slots[1]
        diffs = []
        for k, c in best["components"].items():
            rc = runner["components"].get(k)
            if c["available"] and rc and rc["available"] and c["weight"] > 0:
                diffs.append((c["contribution"] - rc["contribution"], k))
        diffs.sort(reverse=True)
        if diffs and diffs[0][0] > 0.5:
            k = diffs[0][1]
            parts.append(
                f"Compared with the runner-up ({runner['label']}{' at ' + runner['location_name'] if runner['location_name'] != best['location_name'] else ''}), "
                f"the top pick gains most on {best['components'][k]['label'].lower()}: {_reason(k, best, profile, True, slots)}."
            )
        else:
            parts.append(f"The runner-up ({runner['label']}) is almost identical, so either is a reasonable choice.")
    worst = slots[-1]
    weak = sorted(
        (k for k, c in worst["components"].items() if c["available"] and c["weight"] > 0),
        key=lambda k: worst["components"][k]["contribution"] - best["components"][k]["contribution"],
    )
    if weak and worst is not best:
        k = weak[0]
        why = "it is partly outside daylight hours" if (not worst["daylight"] and profile.needs_daylight) else _reason(k, worst, profile, False, slots)
        parts.append(f"The lowest-ranked window ({worst['label']}) falls behind mainly because {why}.")
    station = best.get("station")
    if station:
        if station.get("has_reading"):
            parts.append(
                f"The nearest CPCB station, {station['name']}, is {station['distance_km']:.1f} km away; its reading is shown for context, and conditions at your exact spot may differ."
            )
        else:
            parts.append(
                f"Air quality comes from a coarse model forecast rather than a station; the nearest monitoring station ({station['name']}, {station['distance_km']:.1f} km) has no live reading here, so treat pollution values as approximate."
            )
    if best["missing"]:
        parts.append("Some inputs were unavailable and were not scored: " + ", ".join(best["missing"]) + ".")
    parts.append("These scores compare conditions between windows and are not health or safety advice.")
    return " ".join(parts)
