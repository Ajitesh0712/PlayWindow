"""Runtime configuration, read from environment variables (and an optional .env file).

Nothing secret is ever sent to the frontend. Every optional integration degrades
gracefully when its variables are absent.
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


def _bool(name: str, default: bool = False) -> bool:
    v = os.getenv(name)
    if v is None:
        return default
    return v.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    timezone: str = os.getenv("PLAYWINDOW_TIMEZONE", "Asia/Kolkata")
    cors_origins: tuple[str, ...] = tuple(
        o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()
    )
    data_dir: Path = Path(os.getenv("PLAYWINDOW_DATA_DIR", str(BACKEND_DIR / "data")))

    # Cache TTLs (seconds)
    weather_ttl: int = int(os.getenv("WEATHER_CACHE_TTL", "900"))
    air_ttl: int = int(os.getenv("AIR_CACHE_TTL", "900"))
    places_ttl: int = int(os.getenv("PLACES_CACHE_TTL", str(7 * 24 * 3600)))
    cpcb_ttl: int = int(os.getenv("CPCB_CACHE_TTL", "900"))

    # CPCB real-time AQI via the Government of India open data platform (data.gov.in).
    data_gov_in_api_key: str | None = os.getenv("DATA_GOV_IN_API_KEY") or None
    cpcb_resource_id: str = os.getenv("CPCB_RESOURCE_ID", "3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69")

    # AWS (all optional)
    aws_region: str = os.getenv("AWS_REGION", os.getenv("AWS_DEFAULT_REGION", "ap-south-1"))
    bedrock_enabled: bool = _bool("BEDROCK_ENABLED", False)
    bedrock_model_id: str | None = os.getenv("BEDROCK_MODEL_ID") or None
    # "mantle" = Claude in Amazon Bedrock Messages endpoint (default);
    # "runtime" = legacy bedrock-runtime InvokeModel path (use a global./apac. inference-profile model ID).
    bedrock_client: str = os.getenv("BEDROCK_CLIENT", "mantle").lower()
    # Amazon Cognito (optional). When set, signed-in users' plans are keyed by their Cognito user id.
    cognito_user_pool_id: str | None = os.getenv("COGNITO_USER_POOL_ID") or None
    cognito_client_id: str | None = os.getenv("COGNITO_CLIENT_ID") or None
    plans_table: str | None = os.getenv("PLANS_TABLE") or None  # DynamoDB table name
    archive_bucket: str | None = os.getenv("ARCHIVE_BUCKET") or None  # S3 bucket for raw dataset archive

    overpass_timeout: float = float(os.getenv("OVERPASS_TIMEOUT", "12"))
    running_on_lambda: bool = bool(os.getenv("AWS_LAMBDA_FUNCTION_NAME"))

    user_agent: str = os.getenv("HTTP_USER_AGENT", "PlayWindow/0.1 (outdoor activity planner)")


settings = Settings()
settings.data_dir.mkdir(parents=True, exist_ok=True)
