import struct
from datetime import datetime, timezone

import pytest

from adapters import gatt_codec
from domain.control import ControlResult
from domain.models import BatteryLevel, DeviceStatus, DeviceStatusReading, HeartRateReading, StepReading

TS = datetime(2026, 1, 1, tzinfo=timezone.utc)


@pytest.mark.unit
def test_encode_heart_rate_layout():
    reading = HeartRateReading(device_id="d1", value=74, seq=12, ts=TS)
    frame = gatt_codec.encode_reading(reading)
    assert frame[0] == gatt_codec.CHARACTERISTIC_HEART_RATE
    flags, value, seq = struct.unpack("<BBH", frame[1:])
    assert (flags, value, seq) == (0, 74, 12)


@pytest.mark.unit
def test_encode_battery_level_layout():
    reading = BatteryLevel(device_id="d1", percent=82, seq=5, ts=TS)
    frame = gatt_codec.encode_reading(reading)
    assert frame[0] == gatt_codec.CHARACTERISTIC_BATTERY_LEVEL
    percent, seq = struct.unpack("<BH", frame[1:])
    assert (percent, seq) == (82, 5)


@pytest.mark.unit
def test_encode_step_count_layout():
    reading = StepReading(device_id="d1", cumulative=3214, delta=2, seq=7, ts=TS)
    frame = gatt_codec.encode_reading(reading)
    assert frame[0] == gatt_codec.CHARACTERISTIC_STEP_COUNT
    cumulative, delta, seq = struct.unpack("<IhH", frame[1:])
    assert (cumulative, delta, seq) == (3214, 2, 7)


@pytest.mark.unit
def test_encode_device_status_layout():
    reading = DeviceStatusReading(device_id="d1", status=DeviceStatus.STREAMING, seq=3, ts=TS)
    frame = gatt_codec.encode_reading(reading)
    assert frame[0] == gatt_codec.CHARACTERISTIC_DEVICE_STATUS
    status_code, seq = struct.unpack("<BH", frame[1:])
    assert (status_code, seq) == (3, 3)


@pytest.mark.unit
def test_seq_wraps_at_uint16_boundary():
    reading = HeartRateReading(device_id="d1", value=74, seq=65536, ts=TS)
    with pytest.raises(struct.error):
        gatt_codec.encode_reading(reading)  # caller must mod seq before constructing; documents the boundary


@pytest.mark.unit
def test_encode_frame_rejects_oversized_payload():
    with pytest.raises(gatt_codec.PayloadTooLargeError):
        gatt_codec._frame(gatt_codec.CHARACTERISTIC_HEART_RATE, b"x" * gatt_codec.MTU)


@pytest.mark.unit
def test_decode_control_write_set_playback_speed():
    payload = bytes([gatt_codec.OPCODE_SET_PLAYBACK_SPEED]) + struct.pack("<f", 60.0)
    command = gatt_codec.decode_control_write(payload)
    assert command.multiplier == pytest.approx(60.0)


@pytest.mark.unit
def test_decode_control_write_request_sync():
    payload = bytes([gatt_codec.OPCODE_REQUEST_SYNC])
    command = gatt_codec.decode_control_write(payload)
    assert command.__class__.__name__ == "RequestSyncCommand"


@pytest.mark.unit
def test_decode_control_write_ota_stub():
    version = b"1.2.3"
    payload = bytes([gatt_codec.OPCODE_OTA_STUB, len(version)]) + version
    command = gatt_codec.decode_control_write(payload)
    assert command.version == "1.2.3"


@pytest.mark.unit
def test_decode_control_write_rejects_unknown_opcode():
    with pytest.raises(gatt_codec.MalformedControlWriteError):
        gatt_codec.decode_control_write(bytes([0xFF]))


@pytest.mark.unit
def test_decode_control_write_rejects_truncated_payload():
    with pytest.raises(gatt_codec.MalformedControlWriteError):
        gatt_codec.decode_control_write(bytes([gatt_codec.OPCODE_SET_PLAYBACK_SPEED, 0x00]))  # missing 3 bytes


@pytest.mark.unit
def test_decode_control_write_rejects_empty_payload():
    with pytest.raises(gatt_codec.MalformedControlWriteError):
        gatt_codec.decode_control_write(b"")


@pytest.mark.unit
def test_decode_control_write_set_activity_mode():
    payload = bytes([gatt_codec.OPCODE_SET_ACTIVITY_MODE, 1])  # 1 = workout
    command = gatt_codec.decode_control_write(payload)
    assert command.mode == "workout"


@pytest.mark.unit
def test_decode_control_write_set_activity_mode_rest_and_sleep():
    rest_payload = bytes([gatt_codec.OPCODE_SET_ACTIVITY_MODE, 0])
    sleep_payload = bytes([gatt_codec.OPCODE_SET_ACTIVITY_MODE, 2])
    assert gatt_codec.decode_control_write(rest_payload).mode == "rest"
    assert gatt_codec.decode_control_write(sleep_payload).mode == "sleep"


@pytest.mark.unit
def test_decode_control_write_rejects_unknown_activity_mode_code():
    payload = bytes([gatt_codec.OPCODE_SET_ACTIVITY_MODE, 0xFF])
    with pytest.raises(gatt_codec.MalformedControlWriteError):
        gatt_codec.decode_control_write(payload)


@pytest.mark.unit
def test_decode_control_write_rejects_truncated_activity_mode():
    with pytest.raises(gatt_codec.MalformedControlWriteError):
        gatt_codec.decode_control_write(bytes([gatt_codec.OPCODE_SET_ACTIVITY_MODE]))


@pytest.mark.unit
def test_encode_control_response_round_trips():
    response = gatt_codec.encode_control_response(
        gatt_codec.OPCODE_SET_PLAYBACK_SPEED, ControlResult(success=True, message="speed=60x")
    )
    assert response[0] == gatt_codec.CHARACTERISTIC_CONTROL_POINT
    opcode, result_code, length = response[1], response[2], response[3]
    message = response[4 : 4 + length].decode("utf-8")
    assert opcode == gatt_codec.OPCODE_SET_PLAYBACK_SPEED
    assert result_code == gatt_codec.RESULT_OK
    assert message == "speed=60x"
