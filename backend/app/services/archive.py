"""Optional archive of fetched environmental datasets to Amazon S3.

When ``ARCHIVE_BUCKET`` is set, each recommendation run stores the raw hourly
forecast/air-quality series it used under
``s3://<bucket>/raw/<source>/<YYYY-MM-DD>/<lat>_<lon>_<HHMM>.json`` so the data can
later be used to evaluate forecast accuracy or tune the scoring weights.
Failures are logged and never affect the user request.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Any

from ..config import settings

log = logging.getLogger("playwindow.archive")


def archive(source: str, lat: float, lon: float, payload: Any) -> None:
    if not settings.archive_bucket:
        return
    try:
        import boto3

        now = datetime.now(timezone.utc)
        key = f"raw/{source}/{now:%Y-%m-%d}/{lat:.3f}_{lon:.3f}_{now:%H%M}.json"
        boto3.client("s3", region_name=settings.aws_region).put_object(
            Bucket=settings.archive_bucket, Key=key, Body=json.dumps(payload).encode(), ContentType="application/json"
        )
    except Exception as exc:
        log.warning("S3 archive failed: %s", exc)
