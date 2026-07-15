from datetime import datetime, timezone

import pytest

from application.sampling import SamplingUseCase
from domain.models import DeviceStatus
from domain.state_machine import ConnectionStateMachine
from domain.waveform import StepCadenceModel, WaveformGenerator


class FakeClock:
    def __init__(self):
        self.t = datetime(2026, 1, 1, tzinfo=timezone.utc)

    def now(self):
        return self.t

    async def sleep(self, seconds):
        pass


class FakeSink:
    def __init__(self):
        self.published = []

    async def publish(self, reading):
        self.published.append(reading)


def make_use_case():
    return SamplingUseCase(
        device_id="sim-device-001",
        waveform=WaveformGenerator(seed=1),
        steps=StepCadenceModel(seed=1),
        state_machine=ConnectionStateMachine(),
        clock=FakeClock(),
        sink=FakeSink(),
    )


@pytest.mark.unit
async def test_readings_buffered_while_not_streaming():
    use_case = make_use_case()
    await use_case.tick()
    assert use_case._sink.published == []
    assert len(use_case._buffer) == 3


@pytest.mark.unit
async def test_readings_published_and_buffer_flushed_once_streaming():
    use_case = make_use_case()
    await use_case.tick()  # buffered — no client yet
    use_case.on_client_connected()
    await use_case.tick()
    assert use_case._state_machine.status == DeviceStatus.STREAMING
    # first tick's 3 buffered readings flushed, then this tick's 3 published
    assert len(use_case._sink.published) == 6
    assert len(use_case._buffer) == 0
