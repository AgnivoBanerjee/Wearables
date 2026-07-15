"""Domain entities: Reading and Device.

Flatter than the firmware simulator's per-characteristic dataclasses —
matches the `readings` table's single `value` column (docs/05 §3).
IngestReadings (application layer) is what translates an incoming
characteristic-specific payload into this shape.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class Reading:
    device_id: str
    characteristic: str
    value: float
    ts: datetime


@dataclass(frozen=True)
class Device:
    id: str
    status: str
    last_seen: datetime
