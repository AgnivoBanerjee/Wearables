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


# Control Point is protobuf now (proto/control.proto, control_pb2.py),
# not this module's own hand-packed layout — these tests build/decode
# real protobuf ControlCommand/ControlResponse messages rather than
# hand-assembled byte sequences, mirroring what a real central (the SDK)
# or firmware (nanopb) independently encodes.
from adapters import control_pb2


@pytest.mark.unit
def test_decode_control_write_set_playback_speed():
    payload = control_pb2.ControlCommand(set_playback_speed={"multiplier": 60.0}).SerializeToString()
    opcode, command = gatt_codec.decode_control_write(payload)
    assert opcode == gatt_codec.OPCODE_SET_PLAYBACK_SPEED
    assert command.multiplier == pytest.approx(60.0)


@pytest.mark.unit
def test_decode_control_write_request_sync():
    payload = control_pb2.ControlCommand(request_sync={}).SerializeToString()
    opcode, command = gatt_codec.decode_control_write(payload)
    assert opcode == gatt_codec.OPCODE_REQUEST_SYNC
    assert command.__class__.__name__ == "RequestSyncCommand"


@pytest.mark.unit
def test_decode_control_write_ota_stub():
    payload = control_pb2.ControlCommand(ota_stub={"version": "1.2.3"}).SerializeToString()
    opcode, command = gatt_codec.decode_control_write(payload)
    assert opcode == gatt_codec.OPCODE_OTA_STUB
    assert command.version == "1.2.3"


@pytest.mark.unit
def test_decode_control_write_rejects_malformed_protobuf():
    with pytest.raises(gatt_codec.MalformedControlWriteError):
        # A tag byte claiming a length-delimited field (wire type 2) with
        # no length/data following at all — invalid protobuf, not just an
        # unrecognized field.
        gatt_codec.decode_control_write(bytes([0x1A]))


@pytest.mark.unit
def test_decode_control_write_rejects_empty_payload():
    # Valid, parseable protobuf (an empty message), but no oneof field
    # was ever set — the protobuf equivalent of the old "empty control
    # write" case, since there's no length byte to check anymore.
    with pytest.raises(gatt_codec.MalformedControlWriteError):
        gatt_codec.decode_control_write(b"")


@pytest.mark.unit
def test_decode_control_write_set_activity_mode():
    payload = control_pb2.ControlCommand(set_activity_mode={"mode": 1}).SerializeToString()  # 1 = workout
    opcode, command = gatt_codec.decode_control_write(payload)
    assert opcode == gatt_codec.OPCODE_SET_ACTIVITY_MODE
    assert command.mode == "workout"


@pytest.mark.unit
def test_decode_control_write_set_activity_mode_rest_and_sleep():
    rest_payload = control_pb2.ControlCommand(set_activity_mode={"mode": 0}).SerializeToString()
    sleep_payload = control_pb2.ControlCommand(set_activity_mode={"mode": 2}).SerializeToString()
    assert gatt_codec.decode_control_write(rest_payload)[1].mode == "rest"
    assert gatt_codec.decode_control_write(sleep_payload)[1].mode == "sleep"


@pytest.mark.unit
def test_decode_control_write_rejects_unknown_activity_mode_code():
    # 99 isn't a valid wearable.control.ActivityMode enum value, but
    # proto3 enums accept any int32 on the wire (unlike a C enum) — this
    # exercises gatt_codec's own _ACTIVITY_MODE_BY_CODE lookup rejecting
    # it, not a protobuf-level decode failure.
    payload = control_pb2.ControlCommand(set_activity_mode={"mode": 99}).SerializeToString()
    with pytest.raises(gatt_codec.MalformedControlWriteError):
        gatt_codec.decode_control_write(payload)


@pytest.mark.unit
def test_encode_control_response_round_trips():
    response = gatt_codec.encode_control_response(
        gatt_codec.OPCODE_SET_PLAYBACK_SPEED, ControlResult(success=True, message="speed=60x")
    )
    assert response[0] == gatt_codec.CHARACTERISTIC_CONTROL_POINT
    resp = control_pb2.ControlResponse()
    resp.ParseFromString(response[1:])
    assert resp.opcode == gatt_codec.OPCODE_SET_PLAYBACK_SPEED
    assert resp.success is True
    assert resp.message == "speed=60x"


@pytest.mark.unit
def test_encode_control_write_round_trips_through_decode():
    # encode_control_write is the test-only inverse of decode_control_write
    # (mirrors what a real central sends) — round-tripping through both
    # is a real end-to-end check of gatt_codec's own protobuf usage, not
    # just of control_pb2.py directly.
    write = gatt_codec.encode_control_write(gatt_codec.OPCODE_SET_ACTIVITY_MODE, mode=2)  # 2 = sleep
    opcode, command = gatt_codec.decode_control_write(write[1:])
    assert opcode == gatt_codec.OPCODE_SET_ACTIVITY_MODE
    assert command.mode == "sleep"
