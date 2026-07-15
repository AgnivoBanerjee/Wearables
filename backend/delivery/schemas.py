"""Pydantic request/response schemas — shape validation only (types,
required fields). Business-rule validation (ranges, timestamp sanity)
lives in domain/validation.py, not here.
"""
from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel


class ReadingIn(BaseModel):
    characteristic: str
    value: float
    ts: datetime


class IngestRequest(BaseModel):
    device_id: str
    readings: list[ReadingIn]


class IngestResponse(BaseModel):
    accepted: int
    rejected: int


class ReadingOut(BaseModel):
    device_id: str
    characteristic: str
    value: float
    ts: datetime
