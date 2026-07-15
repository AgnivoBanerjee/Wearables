"""Ports — interfaces the application layer needs from the outside world.

Adapters implement these; application never imports a concrete adapter
class, only these interfaces (docs/08 §2).
"""
from __future__ import annotations

from datetime import datetime
from typing import Protocol

from domain.models import Device, Reading


class ReadingsRepository(Protocol):
    def add(self, reading: Reading) -> None: ...
    def latest(self, device_id: str, characteristic: str, limit: int = 1) -> list[Reading]: ...
    def window(self, device_id: str, since: datetime, until: datetime) -> list[Reading]: ...


class DevicesRepository(Protocol):
    def touch(self, device_id: str, ts: datetime) -> Device: ...


class Clock(Protocol):
    def now(self) -> datetime: ...
