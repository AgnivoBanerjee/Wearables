"""Sampling use case — ticks the domain models on schedule, buffers while
disconnected, and publishes through the ReadingsSink port while streaming.
Also handles Control Point commands (docs/03 §4.5), decoded from bytes by
the adapter and handed here as domain command objects.

No import of websockets or any transport here: this orchestrates domain
logic and reaches the outside world only through the ports above.
"""
from __future__ import annotations

import logging

from application.ports import ClockSource, ReadingsSink
from domain.buffer import ReadingBuffer
from domain.control import (
    ControlResult,
    OtaStubCommand,
    RequestSyncCommand,
    SetActivityModeCommand,
    SetPlaybackSpeedCommand,
)
from domain.models import (
    BatteryLevel,
    DeviceStatus,
    DeviceStatusReading,
    HeartRateReading,
    StepReading,
)
from domain.state_machine import ConnectionStateMachine
from domain.waveform import StepCadenceModel, WaveformGenerator

logger = logging.getLogger(__name__)


class SamplingUseCase:
    def __init__(
        self,
        device_id: str,
        waveform: WaveformGenerator,
        steps: StepCadenceModel,
        state_machine: ConnectionStateMachine,
        clock: ClockSource,
        sink: ReadingsSink,
        tick_seconds: float = 1.0,
        buffer_capacity: int = 500,
    ) -> None:
        self._device_id = device_id
        self._waveform = waveform
        self._steps = steps
        self._state_machine = state_machine
        self._clock = clock
        self._sink = sink
        self._tick_seconds = tick_seconds
        self._buffer: ReadingBuffer = ReadingBuffer(capacity=buffer_capacity)
        self._battery_percent = 100.0
        self._seq = {"heart_rate": 0, "step_count": 0, "battery_level": 0, "device_status": 0}

    def _next_seq(self, characteristic: str) -> int:
        value = self._seq[characteristic] % 65536
        self._seq[characteristic] += 1
        return value

    async def run_forever(self) -> None:
        while True:
            await self.tick()
            await self._clock.sleep(self._tick_seconds)

    async def tick(self) -> None:
        ts = self._clock.now()
        hr = self._waveform.tick(self._tick_seconds)
        cumulative, delta = self._steps.tick(self._tick_seconds, active=self._waveform.is_active)
        self._battery_percent = max(0.0, self._battery_percent - 0.0005 * self._tick_seconds)

        readings = [
            HeartRateReading(device_id=self._device_id, value=hr, seq=self._next_seq("heart_rate"), ts=ts),
            StepReading(
                device_id=self._device_id,
                cumulative=cumulative,
                delta=delta,
                seq=self._next_seq("step_count"),
                ts=ts,
            ),
            BatteryLevel(
                device_id=self._device_id,
                percent=round(self._battery_percent),
                seq=self._next_seq("battery_level"),
                ts=ts,
            ),
        ]

        await self._publish_or_buffer(readings)

    async def _publish_or_buffer(self, readings: list) -> None:
        if self._state_machine.status == DeviceStatus.STREAMING:
            if len(self._buffer):
                flushed = self._buffer.drain()
                for buffered in flushed:
                    await self._sink.publish(buffered)
                logger.info("flushed %d buffered readings on reconnect", len(flushed))
            for reading in readings:
                await self._sink.publish(reading)
        else:
            for reading in readings:
                self._buffer.push(reading)

    async def _emit_status(self) -> None:
        status = self._state_machine.status
        reading = DeviceStatusReading(
            device_id=self._device_id,
            status=status,
            seq=self._next_seq("device_status"),
            ts=self._clock.now(),
        )
        await self._publish_or_buffer([reading])

    async def on_client_connected(self) -> None:
        # Only transition if not already streaming: a 2nd+ client connecting
        # while a session is already live must not re-run CONNECTED->STREAMING
        # (illegal from STREAMING) - but it still needs the status broadcast
        # below, which is what a newly-joined client relies on to learn the
        # device is actually connected. Without this, a client that isn't
        # first to connect gets real telemetry but never learns it's
        # "connected" - live data with a stuck "Connecting..." UI.
        if self._state_machine.status != DeviceStatus.STREAMING:
            self._state_machine.transition_to(DeviceStatus.CONNECTED)
            self._state_machine.transition_to(DeviceStatus.STREAMING)
            logger.info("state -> %s", self._state_machine.status)
        await self._emit_status()

    async def on_client_disconnected(self) -> None:
        self._state_machine.transition_to(DeviceStatus.DISCONNECTED)
        self._state_machine.transition_to(DeviceStatus.RECONNECTING)
        logger.info("state -> %s", self._state_machine.status)
        await self._emit_status()

    async def handle_control(self, command) -> ControlResult:
        if isinstance(command, SetPlaybackSpeedCommand):
            self._clock.set_speed(command.multiplier)
            logger.info("playback speed -> %.1fx", command.multiplier)
            return ControlResult(success=True, message=f"speed={command.multiplier:g}x")

        if isinstance(command, RequestSyncCommand):
            count = len(self._buffer)
            if self._state_machine.status == DeviceStatus.STREAMING and count:
                flushed = self._buffer.drain()
                for buffered in flushed:
                    await self._sink.publish(buffered)
                logger.info("request_sync flushed %d buffered readings", len(flushed))
                return ControlResult(success=True, message=f"flushed={len(flushed)}")
            return ControlResult(success=True, message="nothing to flush")

        if isinstance(command, OtaStubCommand):
            logger.info("ota_stub received version=%s (not implemented, stub)", command.version)
            return ControlResult(success=True, message="updated")

        if isinstance(command, SetActivityModeCommand):
            self._waveform.set_forced_mode(command.mode)
            logger.info("activity mode -> %s", command.mode)
            return ControlResult(success=True, message=f"mode={command.mode}")

        return ControlResult(success=False, message="unknown command")
