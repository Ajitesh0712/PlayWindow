# PlayWindow

**Find your best window to go outdoors.**

PlayWindow tells you *when* and *where* to do an outdoor activity in Delhi NCR. It doesn't just show weather and AQI. It scores every candidate time slot at up to three locations with a transparent, activity-specific engine, ranks them, explains each ranking, and rates how far to trust the data.

**Built for winter.** In Delhi NCR's winter, smog builds up overnight, mornings can be foggy and near-freezing, and daylight is short. Students, runners, cyclists and weekend cricketers have to guess when it's reasonable to go out. PlayWindow compares the hours and places for them, flags fog, cold and darkness, and explains its pick.

**Runs on AWS:** Lambda, API Gateway, DynamoDB, Cognito, Bedrock and S3 (plus optional CloudFront), all defined in one AWS SAM template and deployed with `./deploy.sh`. See [DEPLOY.md](DEPLOY.md).

## Quick start

Requirements: Python 3.11+ and Node 20+.

```bash
# Backend (FastAPI, port 8000)
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env           # optional, every integration is off by default
.venv/bin/uvicorn app.main:app --reload --port 8000
```

```bash
# Frontend (Vite + React, port 5173; proxies /api to :8000)
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. API docs are at http://localhost:8000/docs.

Run the engine tests:

```bash
cd backend && .venv/bin/python -m pytest -q
```

15 tests cover slot generation, scoring rules, confidence, and Cognito token verification.

## What's in it

| Page | What it does |
|---|---|
| **Landing** | Hero, how it works, supported activities, features, and a clearly labelled illustrative example |
| **Dashboard** | Current weather and air quality at your home location, nearest monitoring station, 24 h temperature/PM2.5 chart, upcoming saved plans, best 1-hour windows for the rest of today or tomorrow |
| **Plan** | Activity (7 types), duration (1–3 h), day (next 4 days), up to 3 locations (search, map click, or "near me"), and a morning/afternoon/evening/custom window. Ends with **Find My Best Window** |
| **Results** | Best, second and third options, each with score, metrics, confidence, station distance and reasons. Also: a score-by-start-time chart, location comparison with map, a sortable/filterable table of every slot, a side-by-side compare tray (up to 3 slots), save to plans, an "Explain these results" narrative, and a sources & method panel |
| **Explore** | Leaflet/OSM map of parks, sports grounds and outdoor gyms, plus air-quality monitoring stations as a separate layer. "Plan here" sends a place to the planner |
| **My Plans** | Upcoming and past plans, delete with confirmation, side-by-side comparison of saved options, re-check against the latest forecast |

## Data sources and honesty rules

| Data | Source | Kind |
|---|---|---|
| Temperature, feels-like, humidity, wind, gusts, rain probability, precipitation, visibility, UV, sunrise/sunset | [Open-Meteo Forecast API](https://open-meteo.com/en/docs) | Model forecast |
| PM2.5, PM10, US AQI | [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) (Copernicus CAMS global, ~40 km grid) | Model forecast |
| Station readings | [CPCB](https://airquality.cpcb.gov.in/) real-time feed via data.gov.in (needs `DATA_GOV_IN_API_KEY`) | Observation |
| Parks, grounds, gyms | OpenStreetMap via Overpass (3 mirrors). If all fail, a small curated list, labelled as a fallback | Map data |
| Station positions when no CPCB key is set | Reference list of CPCB/DPCC/UPPCB/HSPCB station locations (approximate, no readings) | Reference |
| Locality search | Curated NCR list plus Open-Meteo geocoding, filtered to the NCR bounding box | — |

- **Nothing is invented.** A missing variable is dropped from the score, listed on the slot, and costs confidence points.
- **Sources and timestamps everywhere.** Each source is tagged `live`, `cached` or `stale` with its fetch time. Model values are labelled as model values.
- **Stations are never mapped onto parks.** The engine uses the forecast at the chosen point and reports the nearest station's name and distance (and its reading, if live) for context only.
- **Demo data is opt-in.** If live APIs fail and nothing is cached, the results page offers "Continue with demonstration data". That data is synthetic, shown with a banner, and capped at confidence 20.
- **Not health advice.** Scores compare conditions between windows. The UI and the AI prompt both say so.

## Recommendation engine (`backend/app/engine/`)

No LLM touches the numbers.

1. **Collect** hourly forecast and air-quality series for each location (`services/weather.py`, `services/air_quality.py`).
2. **Generate slots** (`recommender.generate_slots`): overlapping slots that start on the hour, fit entirely inside the window, and haven't started yet. Example: 2 h in 8–16 gives 8–10, 9–11, … 14–16.
3. **Score components** (`scoring.py`), each 0–100:
   - *Air*: PM2.5/PM10 mapped to an **indicative** index using CPCB NAQI breakpoints, then a suitability curve. A steeper exponent applies for high-intensity activities.
   - *Temperature*: feels-like temperature against the activity's comfort band, with separate cold and hot penalties per °C.
   - *Rain*: rain probability × activity rain sensitivity, plus an expected-rainfall penalty.
   - *Humidity*: comfortable band 30–60 %, with an extra penalty when it's both hot and humid.
   - *Wind*: full score up to the activity's ideal maximum, falling to 0 at its limit (gust-aware).
   - *Visibility*: falls below an activity threshold.
4. **Combine** with per-activity weights (`profiles.py`, documented inline). Missing components are skipped and the remaining weights re-normalised. Activities that need daylight (cricket, football) get ×0.6 for slots that fall partly in darkness.
5. **Rank** all slots across all locations (score, then confidence, then earlier start). Pick the top 3 and the best slot per location.
6. **Confidence** (`confidence.py`), separate from suitability: starts at 100 and loses points for forecast horizon, model-only air quality, station distance and observation age (when live), each missing variable, stale cache, and demo data. High is ≥ 75, Medium ≥ 50.
7. **Explain** (`explain.py`): deterministic per-slot reasons relative to the other windows, a summary, and a fuller narrative for the Explain button.

Example weights:

| Activity | Air | Temp | Rain | Humidity | Wind | Visibility |
|---|---|---|---|---|---|---|
| Cricket | 28 % | 20 % | **30 %** | 10 % | 7 % | 5 % |
| Running | **40 %** | 25 % | 10 % | 15 % | 7 % | 3 % |
| Walking | 35 % | 25 % | 15 % | 10 % | 10 % | 5 % |
| Cycling | 33 % | 20 % | 17 % | 8 % | 14 % | 8 % |

## AI explanations (Amazon Bedrock)

`POST /api/explanations` sends the **already-calculated** results to Claude on Amazon Bedrock (`services/bedrock.py`, Anthropic SDK `AnthropicBedrockMantle` client, default model `anthropic.claude-opus-5-5`, low effort). The system prompt limits the model to the supplied numbers, forbids safety or medical claims, and requires it to state uncertainty.

To turn it on, set `BEDROCK_ENABLED=true` and `AWS_REGION`, and have AWS credentials available. If Bedrock is off, errors, or declines, the endpoint returns the deterministic narrative and says so in the UI.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/weather?lat&lon&days&start&end` | Hourly forecast and current model conditions |
| GET | `/api/air-quality?lat&lon&days` | Model PM series plus nearest station |
| GET | `/api/locations?lat&lon&radius_m` | Parks/grounds/gyms and monitoring stations |
| GET | `/api/geocode?q` | NCR location search |
| POST | `/api/recommendations` | `{activity, duration_hours, date, time_window, locations[≤3], demo?}` → ranked slots, breakdown, confidence |
| POST | `/api/explanations` | `{recommendation, mode}` → explanation text and which generator produced it |
| GET/POST | `/api/plans` | List or save plans (Cognito user if signed in, else the `X-User-Id` browser id) |
| DELETE | `/api/plans/{id}` | Delete a plan |
| GET | `/api/me` | Whether the caller is signed in (Cognito) |
| GET | `/api/health`, `/api/activities` | Runtime and integration status, activity profiles |

Upstream failures return `502` with `{error, source, message}`. Validation problems return `422` with a readable message. Responses are cached on disk with TTLs, and expired copies are served as `stale` if the upstream API is down.

## AWS architecture

```
Browser ──HTTPS──► Amazon API Gateway (HTTP API) ──► AWS Lambda (FastAPI + Mangum, arm64)
                                                    ├─ serves the React site and /api/*
                                                    ├─► Amazon DynamoDB   saved plans
                                                    ├─► Amazon Bedrock    Claude explanations
                                                    ├─► Amazon S3         raw dataset archive
                                                    ├─► Amazon Cognito    verifies sign-in tokens (JWKS)
                                                    └─► Open-Meteo / OpenStreetMap / CPCB (external data)
```

Optional: `ENABLE_CLOUDFRONT=true ./deploy.sh` hosts the site on S3 + CloudFront instead, with `/api/*` routed to API Gateway. New AWS accounts must first be verified by AWS Support before they can create CloudFront distributions, which is why it's off by default.

- **AWS SAM** ([`template.yaml`](template.yaml)) defines every resource. [`deploy.sh`](deploy.sh) builds the website and a Linux/arm64 Lambda package that contains it (no Docker), then deploys the stack and prints the live URL. [`scripts/destroy.sh`](scripts/destroy.sh) removes it all.
- **Sign-in (Amazon Cognito + AWS Amplify).** Sign-up and sign-in are optional. Signed-in users' plans are stored under `cognito:<sub>`. The browser sends the Cognito ID token in an `X-Id-Token` header (CloudFront forwards custom headers when it's enabled), and the backend verifies its signature, issuer, audience, expiry and `token_use` against the user pool's public keys ([`services/auth.py`](backend/app/services/auth.py)). Anonymous visitors still work, using a per-browser id.
- The site footer shows live status from `/api/health`: *Running on AWS · Lambda region · Plans in DynamoDB · Bedrock · Cognito*.

Full walkthrough: [DEPLOY.md](DEPLOY.md).

## Project layout

```
backend/
  app/main.py              FastAPI routes
  app/engine/              profiles, scoring, confidence, recommender, explain, demo
  app/services/            weather, air_quality, places, bedrock, plans_store, archive, http cache
  lambda_handler.py        Lambda entry point
  tests/test_engine.py
frontend/src/
  pages/                   Landing, Dashboard, Plan, Results, Explore, Plans
  components/              Layout, LocationPicker, maps, SlotParts, ui
  lib/                     api client, types, formatting, activities
template.yaml              AWS SAM (Lambda, API Gateway, DynamoDB, Cognito, S3, IAM, optional CloudFront)
deploy.sh                  one-command build + deploy
scripts/destroy.sh         tear everything down
DEPLOY.md                  step-by-step AWS guide
```

## Credits

- Weather and air-quality data: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), using Copernicus CAMS air-quality forecasts.
- Maps and places: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL), via the Overpass API.
- Station data: [CPCB](https://airquality.cpcb.gov.in/) via [data.gov.in](https://data.gov.in/) (Government Open Data License – India), when a key is configured.
- Open-source libraries: FastAPI, Mangum, Pydantic, httpx, PyJWT, React, Vite, Tailwind CSS, Recharts, Leaflet, react-leaflet, Lucide, AWS Amplify, AWS SAM, Boto3, and the Anthropic Python SDK.
- AI coding tools: **Claude Code** (Anthropic) was used to help write this project.

## Known limitations

- The CAMS air-quality model is coarse (~40 km). Nearby locations often get identical pollution values, and it can underestimate Delhi's winter peaks. Live CPCB readings (with a key) are shown alongside but not blended in.
- The public Overpass servers are often overloaded. When they are, Explore shows the curated fallback list.
- The indicative AQI applies 24-hour NAQI breakpoints to hourly values. It's useful for comparing slots, not an official AQI.
