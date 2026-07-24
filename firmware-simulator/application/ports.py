"""Ports — interfaces the application layer needs from the outside world.

Adapters implement these; application never imports a concrete adapter
class, only these interfaces (docs/08 §2).
"""
from __future__ import annotations

from datetime import datetime
from typing import Protocol, Union

from domain.control import ControlResult, OtaStubCommand, RequestSyncCommand, SetPlaybackSpeedCommand
from domain.models import BatteryLevel, DeviceStatusReading, HeartRateReading, StepReading

Reading = Union[HeartRateReading, StepReading, BatteryLevel, DeviceStatusReading]
ControlCommand = Union[SetPlaybackSpeedCommand, RequestSyncCommand, OtaStubCommand]


class ReadingsSink(Protocol):
    async def publish(self, reading: Reading) -> None: ...


class ClockSource(Protocol):
    def now(self) -> datetime: ...
    async def sleep(self, seconds: float) -> None: ...
    def set_speed(self, multiplier: float) -> None: ...


class ConnectionEvents(Protocol):
    """What the transport adapter needs to notify the use case of — the
    reverse direction from ReadingsSink (use case -> adapter). Lets
    mock_ble_sink.py depend on this interface instead of importing
    SamplingUseCase concretely.
    """

    async def on_client_connected(self) -> None: ...
    async def on_client_disconnected(self) -> None: ...
    async def handle_control(self, command: ControlCommand) -> ControlResult: ...
