"""Ports — interfaces the application layer needs from the outside world.

Adapters implement these; application never imports a concrete adapter
class, only these interfaces (docs/08 §2).
"""
from __future__ import annotations

from datetime import datetime
from typing import Protocol, Union

from domain.models import BatteryLevel, DeviceStatusReading, HeartRateReading, StepReading

Reading = Union[HeartRateReading, StepReading, BatteryLevel, DeviceStatusReading]


class ReadingsSink(Protocol):
    async def publish(self, reading: Reading) -> None: ...


class ClockSource(Protocol):
    def now(self) -> datetime: ...
    async def sleep(self, seconds: float) -> None: ...
    def set_speed(self, multiplier: float) -> None: ...
