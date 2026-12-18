"""AWS Lambda entry point (API Gateway HTTP API → FastAPI via Mangum)."""
import os

# Lambda's filesystem is read-only except /tmp.
os.environ.setdefault("PLAYWINDOW_DATA_DIR", "/tmp/playwindow")

from mangum import Mangum  # noqa: E402

from app.main import app  # noqa: E402

handler = Mangum(app, lifespan="off")
