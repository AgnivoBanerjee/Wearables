"""FastAPI app — composition root wiring adapters into use cases, and the
thin HTTP routes that translate requests into use-case calls.

Run with: uvicorn delivery.main:app --port 8000
"""
from __future__ import annotations

from datetime import datetime, timezone

from dotenv import load_dotenv

load_dotenv()

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from adapters.clock import SystemClock
from adapters.db import init_db
from adapters.sqlalchemy_repositories import SqlAlchemyDevicesRepository, SqlAlchemyReadingsRepository
from application.ingest import IngestReadings
from application.list_readings import ListReadings
from delivery.auth import require_auth
from delivery.schemas import IngestRequest, IngestResponse, ReadingOut
from domain.models import Reading

init_db()

readings_repo = SqlAlchemyReadingsRepository()
devices_repo = SqlAlchemyDevicesRepository()
clock = SystemClock()
ingest_readings = IngestReadings(readings_repo, devices_repo, clock)
list_readings = ListReadings(readings_repo)

app = FastAPI(title="Wearables Backend")

# The companion app runs on a different origin (Vite dev server) — without
# this, the browser blocks every POST /ingest and GET /readings call as a
# CORS violation before it ever reaches the routes below.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.post("/ingest", response_model=IngestResponse, dependencies=[Depends(require_auth)])
def ingest(request: IngestRequest) -> IngestResponse:
    readings = [
        Reading(device_id=request.device_id, characteristic=r.characteristic, value=r.value, ts=r.ts)
        for r in request.readings
    ]
    result = ingest_readings(request.device_id, readings)
    return IngestResponse(accepted=result.accepted, rejected=result.rejected)


@app.get("/readings", response_model=list[ReadingOut], dependencies=[Depends(require_auth)])
def get_readings(
    device_id: str,
    characteristic: str | None = None,
    limit: int = 1,
    since: datetime | None = None,
    until: datetime | None = None,
) -> list[ReadingOut]:
    if since is not None:
        readings = list_readings.window(device_id, since, until or datetime.now(timezone.utc))
    elif characteristic is not None:
        readings = list_readings.latest(device_id, characteristic, limit)
    else:
        readings = []

    return [
        ReadingOut(device_id=r.device_id, characteristic=r.characteristic, value=r.value, ts=r.ts)
        for r in readings
    ]
