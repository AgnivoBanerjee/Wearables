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

RESULT_OK = 0x00
RESULT_ERROR = 0x01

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

# Control Point write layout: [opcode][opcode-specific params...]. Sizes are
# named so a slice boundary reads as "the float param" / "the length prefix"
# instead of a bare number that happens to match struct's packed size.
OPCODE_SIZE = 1
FLOAT_SIZE = struct.calcsize("<f")  # SetPlaybackSpeedCommand's multiplier
LENGTH_PREFIX_SIZE = 1  # OtaStubCommand's version-string length prefix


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
    byte) into a domain command. Raises MalformedControlWriteError on a
    truncated payload or unknown opcode."""
    if len(payload) < OPCODE_SIZE:
        raise MalformedControlWriteError("empty control write")

    opcode = payload[0]
    params = payload[OPCODE_SIZE:]

    if opcode == OPCODE_SET_PLAYBACK_SPEED:
        if len(params) < FLOAT_SIZE:
            raise MalformedControlWriteError("set_playback_speed requires a 4-byte float param")
        (multiplier,) = struct.unpack("<f", params[:FLOAT_SIZE])
        return SetPlaybackSpeedCommand(multiplier=multiplier)

    if opcode == OPCODE_REQUEST_SYNC:
        return RequestSyncCommand()

    if opcode == OPCODE_OTA_STUB:
        if len(params) < LENGTH_PREFIX_SIZE:
            raise MalformedControlWriteError("ota_stub requires a length-prefixed version string")
        length = params[0]
        version_bytes = params[LENGTH_PREFIX_SIZE : LENGTH_PREFIX_SIZE + length]
        if len(version_bytes) < length:
            raise MalformedControlWriteError("ota_stub version string truncated")
        return OtaStubCommand(version=version_bytes.decode("utf-8"))

    if opcode == OPCODE_SET_ACTIVITY_MODE:
        if len(params) < ACTIVITY_MODE_SIZE:
            raise MalformedControlWriteError("set_activity_mode requires a 1-byte mode code")
        code = params[0]
        mode = _ACTIVITY_MODE_BY_CODE.get(code)
        if mode is None:
            raise MalformedControlWriteError(f"unknown activity mode code: {code}")
        return SetActivityModeCommand(mode=mode)

    raise MalformedControlWriteError(f"unknown control opcode: {opcode:#x}")


def encode_control_response(opcode: int, result: ControlResult) -> bytes:
    # No truncation: a message that doesn't fit the MTU should raise via
    # _frame(), same as any other oversized payload, not be silently cut
    # off — callers (application/sampling.py) are responsible for keeping
    # ControlResult.message short enough to fit.
    result_code = RESULT_OK if result.success else RESULT_ERROR
    message_bytes = result.message.encode("utf-8")
    payload = struct.pack("<BB", opcode, result_code) + bytes([len(message_bytes)]) + message_bytes
    return _frame(CHARACTERISTIC_CONTROL_POINT, payload)


def encode_control_write(opcode: int, params: bytes = b"") -> bytes:
    """Inverse of decode_control_write's payload half — used by tests (and
    eventually the SDK) to construct an outbound Control Point write."""
    return _frame(CHARACTERISTIC_CONTROL_POINT, bytes([opcode]) + params)
