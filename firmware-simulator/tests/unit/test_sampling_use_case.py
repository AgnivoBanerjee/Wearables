from datetime import datetime, timezone

import pytest

from application.sampling import SamplingUseCase
from domain.control import OtaStubCommand, RequestSyncCommand, SetActivityModeCommand, SetPlaybackSpeedCommand
from domain.models import DeviceStatus, DeviceStatusReading, HeartRateReading
from domain.state_machine import ConnectionStateMachine
from domain.waveform import StepCadenceModel, WaveformGenerator


class FakeClock:
    def __init__(self):
        self.t = datetime(2026, 1, 1, tzinfo=timezone.utc)
        self.speed = 1.0

    def now(self):
        return self.t

    async def sleep(self, seconds):
        pass

    def set_speed(self, multiplier):
        self.speed = multiplier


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
    await use_case.on_client_connected()
    await use_case.tick()
    assert use_case._state_machine.status == DeviceStatus.STREAMING
    # first tick's 3 buffered readings flushed, then this tick's 3 published,
    # plus the DeviceStatusReading emitted by on_client_connected itself
    published_types = [type(r).__name__ for r in use_case._sink.published]
    assert published_types.count("DeviceStatusReading") == 1
    assert len(use_case._sink.published) == 7
    assert len(use_case._buffer) == 0


@pytest.mark.unit
async def test_seq_increments_per_characteristic_across_ticks():
    use_case = make_use_case()
    await use_case.on_client_connected()
    await use_case.tick()
    await use_case.tick()

    hr_readings = [r for r in use_case._sink.published if isinstance(r, HeartRateReading)]
    assert [r.seq for r in hr_readings] == [0, 1]


@pytest.mark.unit
async def test_seq_is_gapless_across_buffer_then_flush():
    use_case = make_use_case()
    await use_case.tick()  # buffered, heart_rate seq 0
    await use_case.tick()  # buffered, heart_rate seq 1
    await use_case.on_client_connected()  # emits status -> buffer non-empty -> flushes seq 0, 1 immediately
    await use_case.tick()  # published live, heart_rate seq 2

    hr_readings = [r for r in use_case._sink.published if isinstance(r, HeartRateReading)]
    assert [r.seq for r in hr_readings] == [0, 1, 2]


@pytest.mark.unit
async def test_device_status_reading_emitted_on_connect_and_disconnect():
    use_case = make_use_case()
    await use_case.on_client_connected()
    await use_case.on_client_disconnected()

    status_readings = [r for r in use_case._sink.published if isinstance(r, DeviceStatusReading)]
    assert [r.status for r in status_readings] == [DeviceStatus.STREAMING]  # disconnect one got buffered, not published
    assert len(use_case._buffer) == 1  # the disconnect status reading, buffered since no client


@pytest.mark.unit
async def test_second_client_connecting_while_already_streaming_still_gets_a_status_reading():
    # Regression: a 2nd+ client joining an already-STREAMING session must
    # not raise (CONNECTED->STREAMING is illegal from STREAMING) and must
    # still receive its own DeviceStatusReading — otherwise it keeps
    # receiving live telemetry but its UI never learns it's connected.
    use_case = make_use_case()
    await use_case.on_client_connected()  # 1st client
    use_case._sink.published.clear()

    await use_case.on_client_connected()  # 2nd client, already STREAMING

    assert use_case._state_machine.status == DeviceStatus.STREAMING
    status_readings = [r for r in use_case._sink.published if isinstance(r, DeviceStatusReading)]
    assert [r.status for r in status_readings] == [DeviceStatus.STREAMING]


@pytest.mark.unit
async def test_handle_control_set_playback_speed():
    use_case = make_use_case()
    result = await use_case.handle_control(SetPlaybackSpeedCommand(multiplier=60.0))
    assert result.success
    assert use_case._clock.speed == 60.0


@pytest.mark.unit
async def test_handle_control_request_sync_flushes_when_streaming():
    use_case = make_use_case()
    await use_case.on_client_connected()
    await use_case.tick()  # published live, buffer stays empty

    result = await use_case.handle_control(RequestSyncCommand())
    assert result.success
    assert "nothing to flush" in result.message


@pytest.mark.unit
async def test_handle_control_ota_stub_reports_success():
    use_case = make_use_case()
    result = await use_case.handle_control(OtaStubCommand(version="1.2.3"))
    assert result.success
    assert result.message == "updated"


@pytest.mark.unit
async def test_handle_control_set_activity_mode_forces_the_waveform():
    use_case = make_use_case()
    result = await use_case.handle_control(SetActivityModeCommand(mode="workout"))
    assert result.success
    assert result.message == "mode=workout"
    assert use_case._waveform.is_active is True
