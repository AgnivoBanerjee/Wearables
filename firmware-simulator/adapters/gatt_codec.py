"""Binary GATT wire encoding/decoding — the adapter-owned half of the
protocol in docs/03_Technical_PRD_Firmware_Simulator.md §4. Domain owns
*what* a reading means (domain/models.py); this module owns *how it's
packed into bytes*, matching the M1 precedent that serialization is an
adapter concern, not domain.

Framing: real BLE identifies a notification by which ATT handle/
characteristic it arrived on (implicit from subscription). The mock
transport multiplexes every characteristic over one WebSocket, so each
message is explicitly framed as `[characteristic_id: 1 byte][payload]`.

Per-characteristic payloads extend each characteristic's BLE-SIG-shaped
base layout (§4.1) with a trailing 2-byte little-endian sequence number
(§4.3) — an intentional, documented extension (the SDK's public API,
docs/12 §3, already commits every reading to carrying `seq`), not a
deviation hidden from the reader. All multi-byte fields are little-endian.
"""
from __future__ import annotations

import struct

from adapters import control_pb2
from domain.control import (
    ControlResult,
    OtaStubCommand,
    RequestSyncCommand,
    SetActivityModeCommand,
    SetPlaybackSpeedCommand,
)
from domain.models import BatteryLevel, DeviceStatus, DeviceStatusReading, HeartRateReading, StepReading

CHARACTERISTIC_HEART_RATE = 0x01
CHARACTERISTIC_BATTERY_LEVEL = 0x02
CHARACTERISTIC_STEP_COUNT = 0x03
CHARACTERISTIC_DEVICE_STATUS = 0x04
CHARACTERISTIC_CONTROL_POINT = 0x05

# Usable bytes after BLE's 3-byte ATT header on the default (un-negotiated)
# 23-byte MTU — a real ceiling, enforced below, not just documented.
MTU = 20

_DEVICE_STATUS_CODES = {
    DeviceStatus.IDLE: 0,
    DeviceStatus.ADVERTISING: 1,
    DeviceStatus.CONNECTED: 2,
    DeviceStatus.STREAMING: 3,
    DeviceStatus.RECONNECTING: 4,
    # DISCONNECTED has no wire code: by definition no connected client is
    # ever there to observe it.
}

OPCODE_SET_PLAYBACK_SPEED = 0x01
OPCODE_REQUEST_SYNC = 0x02
OPCODE_OTA_STUB = 0x03
OPCODE_SET_ACTIVITY_MODE = 0x04

# No RESULT_OK/RESULT_ERROR wire-byte constants anymore: ControlResponse's
# `success` (proto/control.proto) is a real protobuf bool field, not a
# hand-assigned 0x00/0x01 byte this module had to define meaning for
# itself.

# Single-byte mode enum for SetActivityModeCommand — the live demo control
# panel's Workout/Rest/Sleep buttons. Same "one byte, dict-mapped" wire
# convention already used for DeviceStatus above.
_ACTIVITY_MODE_CODES = {"rest": 0, "workout": 1, "sleep": 2}
_ACTIVITY_MODE_BY_CODE = {code: mode for mode, code in _ACTIVITY_MODE_CODES.items()}
ACTIVITY_MODE_SIZE = 1

# Heart Rate Measurement (0x2A37) flags byte: bit0=0 selects the UINT8 value
# format (fine since HR never exceeds 255 bpm); every optional bit (sensor
# contact, energy expended, RR-interval) is left unset. Real value, not a
# placeholder — see the flags-byte table in docs/03 §4.1.
HEART_RATE_FLAGS = 0x00

# Control Point is protobuf (proto/control.proto, control_pb2.py
# generated), not this module's own hand-packed layout the way Heart
# Rate/Battery/Step Count/Device Status still are — see
# decode_control_write/encode_control_response below and
# docs/15_BLE_SDK_Deep_Dive.html for why only Control Point moved. This
# is the third independent implementation of that one schema, alongside
# nanopb (firmware-esp32, C) and protobufjs (sdk/, JS) — the mock
# simulator's Control Point channel has to speak the same wire format the
# SDK's shared protocol.js now emits for every transport, MockTransport
# included, since that encoder isn't per-transport.
_OPCODE_TO_ONEOF_FIELD = {
    OPCODE_SET_PLAYBACK_SPEED: "set_playback_speed",
    OPCODE_REQUEST_SYNC: "request_sync",
    OPCODE_OTA_STUB: "ota_stub",
    OPCODE_SET_ACTIVITY_MODE: "set_activity_mode",
}


class PayloadTooLargeError(ValueError):
    """Raised when an encoded frame would exceed the negotiated MTU."""


class MalformedControlWriteError(ValueError):
    """Raised when an inbound Control Point write can't be decoded."""


def _frame(characteristic_id: int, payload: bytes) -> bytes:
    frame = bytes([characteristic_id]) + payload
    if len(frame) > MTU:
        raise PayloadTooLargeError(f"{len(frame)} bytes exceeds MTU={MTU}")
    return frame


def encode_reading(reading) -> bytes:
    """Dispatches by reading type to the matching characteristic layout,
    returning the fully framed bytes (characteristic ID + payload)."""
    if isinstance(reading, HeartRateReading):
        payload = struct.pack("<BBH", HEART_RATE_FLAGS, reading.value, reading.seq)
        return _frame(CHARACTERISTIC_HEART_RATE, payload)

    if isinstance(reading, BatteryLevel):
        payload = struct.pack("<BH", reading.percent, reading.seq)
        return _frame(CHARACTERISTIC_BATTERY_LEVEL, payload)

    if isinstance(reading, StepReading):
        payload = struct.pack("<IhH", reading.cumulative, reading.delta, reading.seq)
        return _frame(CHARACTERISTIC_STEP_COUNT, payload)

    if isinstance(reading, DeviceStatusReading):
        status_code = _DEVICE_STATUS_CODES[reading.status]
        payload = struct.pack("<BH", status_code, reading.seq)
        return _frame(CHARACTERISTIC_DEVICE_STATUS, payload)

    raise TypeError(f"no wire encoding for {type(reading).__name__}")


def decode_control_write(payload: bytes):
    """Decodes a Control Point write's payload (post characteristic-ID
    byte) — a protobuf-encoded ControlCommand — into (opcode, domain
    command). Returns the opcode alongside the command (unlike the old
    hand-rolled version, which only returned the command) because the
    wire no longer starts with a raw opcode byte mock_ble_sink.py could
    just read off directly — the oneof's field number *is* the opcode,
    but only ControlCommand.ParseFromString() can tell you which oneof
    field was actually set. Raises MalformedControlWriteError on
    malformed protobuf bytes, an empty/unrecognized oneof, or an unknown
    activity mode code — the same failure modes the old version raised,
    just detected by the protobuf runtime instead of hand-written bounds
    checks."""
    cmd = control_pb2.ControlCommand()
    try:
        cmd.ParseFromString(payload)
    except Exception as exc:  # google.protobuf.message.DecodeError
        raise MalformedControlWriteError(f"malformed control write: {exc}") from exc

    which = cmd.WhichOneof("command")

    if which == "set_playback_speed":
        return OPCODE_SET_PLAYBACK_SPEED, SetPlaybackSpeedCommand(multiplier=cmd.set_playback_speed.multiplier)

    if which == "request_sync":
        return OPCODE_REQUEST_SYNC, RequestSyncCommand()

    if which == "ota_stub":
        return OPCODE_OTA_STUB, OtaStubCommand(version=cmd.ota_stub.version)

    if which == "set_activity_mode":
        mode = _ACTIVITY_MODE_BY_CODE.get(cmd.set_activity_mode.mode)
        if mode is None:
            raise MalformedControlWriteError(f"unknown activity mode code: {cmd.set_activity_mode.mode}")
        return OPCODE_SET_ACTIVITY_MODE, SetActivityModeCommand(mode=mode)

    raise MalformedControlWriteError("empty or unrecognized control command")


def encode_control_response(opcode: int, result: ControlResult) -> bytes:
    # Unlike the old hand-rolled layout, there's no manual length-prefix
    # bookkeeping here — protobuf's own string field handles that. A
    # message that doesn't fit the MTU still raises via _frame(), same as
    # any other oversized payload; callers (application/sampling.py) are
    # still responsible for keeping ControlResult.message short enough to
    # fit (see proto/control.options for the real byte-budget math this
    # constrains it to on the firmware side — the simulator has no
    # nanopb-style compile-time cap, but the wire format and MTU ceiling
    # are shared, so the same discipline applies).
    resp = control_pb2.ControlResponse(opcode=opcode, success=result.success, message=result.message)
    return _frame(CHARACTERISTIC_CONTROL_POINT, resp.SerializeToString())


def encode_control_write(opcode: int, **oneof_fields) -> bytes:
    """Inverse of decode_control_write — used by tests to construct an
    outbound Control Point write the way a real central (the SDK) would.
    `oneof_fields` are the opcode's own sub-message fields, e.g.
    encode_control_write(OPCODE_SET_PLAYBACK_SPEED, multiplier=60.0) or
    encode_control_write(OPCODE_REQUEST_SYNC)."""
    oneof_field = _OPCODE_TO_ONEOF_FIELD.get(opcode)
    if oneof_field is None:
        raise ValueError(f"unknown control opcode: {opcode:#x}")
    cmd = control_pb2.ControlCommand(**{oneof_field: oneof_fields})
    return _frame(CHARACTERISTIC_CONTROL_POINT, cmd.SerializeToString())
