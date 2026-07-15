"""Sampling use case — ticks the domain models on schedule, buffers while
disconnected, and publishes through the ReadingsSink port while streaming.

No import of websockets or any transport here: this orchestrates domain
logic and reaches the outside world only through the two ports above.
"""
from __future__ import annotations

import logging

from application.ports import ClockSource, ReadingsSink
from domain.buffer import ReadingBuffer
from domain.models import BatteryLevel, DeviceStatus, HeartRateReading, StepReading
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
            HeartRateReading(device_id=self._device_id, value=hr, ts=ts),
            StepReading(device_id=self._device_id, cumulative=cumulative, delta=delta, ts=ts),
            BatteryLevel(device_id=self._device_id, percent=round(self._battery_percent), ts=ts),
        ]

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

    def on_client_connected(self) -> None:
        self._state_machine.transition_to(DeviceStatus.CONNECTED)
        self._state_machine.transition_to(DeviceStatus.STREAMING)
        logger.info("state -> %s", self._state_machine.status)

    def on_client_disconnected(self) -> None:
        self._state_machine.transition_to(DeviceStatus.DISCONNECTED)
        self._state_machine.transition_to(DeviceStatus.RECONNECTING)
        logger.info("state -> %s", self._state_machine.status)
