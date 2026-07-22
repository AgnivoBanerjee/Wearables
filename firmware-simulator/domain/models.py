"""Value objects the simulator produces.

These are the same shapes that get serialized onto the wire per the real
GATT profile in docs/03_Technical_PRD_Firmware_Simulator.md §4 — domain
owns the shape (including the per-characteristic `seq`, §4.3), adapters
only own binary encoding.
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
    seq: int
    ts: datetime
    unit: str = "bpm"
    characteristic: str = "heart_rate"


@dataclass(frozen=True)
class StepReading:
    device_id: str
    cumulative: int
    delta: int
    seq: int
    ts: datetime
    characteristic: str = "step_count"


@dataclass(frozen=True)
class BatteryLevel:
    device_id: str
    percent: int
    seq: int
    ts: datetime
    unit: str = "percent"
    characteristic: str = "battery_level"

    @property
    def is_low(self) -> bool:
        return self.percent <= 15


@dataclass(frozen=True)
class DeviceStatusReading:
    """A status transition, published/buffered exactly like any other
    reading — real GATT profiles expose Device Status as a Notify
    characteristic (§4.1), not just internal firmware state."""

    device_id: str
    status: DeviceStatus
    seq: int
    ts: datetime
    characteristic: str = "device_status"
