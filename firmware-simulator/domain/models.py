"""Value objects the simulator produces.

These are the same shapes that get serialized onto the wire per the
GATT-shaped contract in docs/03_Technical_PRD_Firmware_Simulator.md §4 —
domain owns the shape, adapters only own serialization.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from enum import Enum


class DeviceStatus(str, Enum):
    IDLE = "IDLE"
    ADVERTISING = "ADVERTISING"
    CONNECTED = "CONNECTED"
    STREAMING = "STREAMING"
    DISCONNECTED = "DISCONNECTED"
    RECONNECTING = "RECONNECTING"


@dataclass(frozen=True)
class HeartRateReading:
    device_id: str
    value: int
    ts: datetime
    unit: str = "bpm"
    characteristic: str = "heart_rate"


@dataclass(frozen=True)
class StepReading:
    device_id: str
    cumulative: int
    delta: int
    ts: datetime
    characteristic: str = "step_count"


@dataclass(frozen=True)
class BatteryLevel:
    device_id: str
    percent: int
    ts: datetime
    unit: str = "percent"
    characteristic: str = "battery_level"

    @property
    def is_low(self) -> bool:
        return self.percent <= 15
