/**
 * Binary GATT wire encoding/decoding — matches
 * firmware-esp32/main/adapters/ble_gatt_profile.c byte-for-byte (same
 * characteristic IDs, same struct layouts, same opcodes). Duplicated
 * intentionally rather than shared: a real device's C firmware and a real
 * phone SDK are two independent implementations of one spec, not one
 * codebase.
 *
 * This is the SDK's adapter: it translates raw bytes into the shapes
 * domain/models.js defines, the same relationship gatt_codec.py has with
 * domain/models.py on the firmware side. Pure — no I/O, no transport, no
 * WebSocket — but "no side effects" doesn't make it domain; the reason
 * this file would ever need to change is "the wire format changed," not
 * "a business rule changed," which is what puts it here instead.
 *
 * `ts` is not stamped here — the GATT profile
 * (docs/15_BLE_SDK_Deep_Dive.html §2) never encodes a timestamp, matching
 * real BLE (a phone timestamps on arrival;
 * it doesn't trust a device wall-clock it can't verify). That stamping
 * happens in application/WearableClient.js at the point a decoded
 * reading is about to be emitted, not during wire translation.
 *
 * Control Point specifically (encode/decode below) is protobuf, not the
 * hand-packed layout Heart Rate/Battery/Step Count/Device Status still
 * use — proto/control.proto is the shared schema, compiled here via
 * protobufjs (control.pb.js, generated — see that file's own header for
 * the regen command) and independently via nanopb on the firmware side
 * (firmware-esp32/main/adapters/ble_gatt_profile.c). See
 * proto/control.proto's header comment for why only this one
 * characteristic moved, and docs/15_BLE_SDK_Deep_Dive.html for the full
 * writeup, including the real MTU-budget tradeoff protobuf's per-field
 * tag overhead forced on both sides.
 */
import { heartRateReading, batteryLevelReading, stepCountReading, statusChangeReading } from '../domain/models.js'
import { PayloadTooLargeError, ProtocolDecodeError } from '../errors.js'
import { wearable } from './control.pb.js'

const { ControlCommand, ControlResponse } = wearable.control

export const CHARACTERISTIC_HEART_RATE = 0x01
export const CHARACTERISTIC_BATTERY_LEVEL = 0x02
export const CHARACTERISTIC_STEP_COUNT = 0x03
export const CHARACTERISTIC_DEVICE_STATUS = 0x04
export const CHARACTERISTIC_CONTROL_POINT = 0x05

// Usable bytes after BLE's 3-byte ATT header on the default (un-negotiated)
// 23-byte MTU — same ceiling the real ESP32 firmware's protocol enforces
// (see docs/15_BLE_SDK_Deep_Dive.html §13 for the byte-budget math).
export const MTU = 20

const STATUS_NAMES = {
  0: 'IDLE',
  1: 'ADVERTISING',
  2: 'CONNECTED',
  3: 'STREAMING',
  4: 'RECONNECTING',
  // DISCONNECTED has no wire code: by definition no connected client is
  // ever there to observe it (same reasoning as gatt_codec.py).
}

export const OPCODE_SET_PLAYBACK_SPEED = 0x01
export const OPCODE_REQUEST_SYNC = 0x02
export const OPCODE_OTA_STUB = 0x03
export const OPCODE_SET_ACTIVITY_MODE = 0x04

// Single-byte mode enum for the live demo control panel's Workout/Rest/
// Sleep buttons — same convention as STATUS_NAMES above, and must match
// gatt_codec.py's _ACTIVITY_MODE_CODES exactly (independent implementation
// of the same spec, not shared code).
const ACTIVITY_MODE_CODES = { rest: 0, workout: 1, sleep: 2 }

const CHARACTERISTIC_ID_SIZE = 1

function decodeHeartRate(view) {
  // payload: flags(u8, ignored — always 0 in v1) + value(u8) + seq(u16 LE)
  return heartRateReading(view.getUint8(1), view.getUint16(2, true))
}

function decodeBatteryLevel(view) {
  // payload: percent(u8) + seq(u16 LE)
  return batteryLevelReading(view.getUint8(0), view.getUint16(1, true))
}

function decodeStepCount(view) {
  // payload: cumulative(u32 LE) + delta(i16 LE) + seq(u16 LE)
  return stepCountReading(view.getUint32(0, true), view.getInt16(4, true), view.getUint16(6, true))
}

function decodeDeviceStatus(view) {
  // payload: status_code(u8) + seq(u16 LE)
  const code = view.getUint8(0)
  const status = STATUS_NAMES[code]
  if (status === undefined) {
    throw new ProtocolDecodeError(`unknown device status code: ${code}`)
  }
  return statusChangeReading(status, view.getUint16(1, true))
}

// Protobuf-decodes a ControlResponse (proto/control.proto) — replaces
// the old hand-rolled [opcode][result_code][msg_len][msg_bytes] parse
// and its hand-rolled UTF-8 decoder (Hermes has no built-in TextDecoder,
// a real bug caught live before this migration — see docs/15's §11).
// protobufjs implements its own UTF-8 decode internally (util/utf8.js)
// rather than relying on the global TextDecoder for short strings — but
// it still *constructs* one unconditionally at module load for its
// long-string fast path, which is why companion-app-native/index.js
// carries a small TextDecoder polyfill: without it, merely importing
// this file would throw on Hermes, not just decoding a response.
function decodeControlResponse(bytes) {
  let resp
  try {
    resp = ControlResponse.decode(bytes)
  } catch (err) {
    throw new ProtocolDecodeError(`malformed control response: ${err.message}`)
  }
  return {
    type: 'controlResponse',
    opcode: resp.opcode,
    success: resp.success,
    message: resp.message ?? '',
  }
}

const MIN_PAYLOAD_LENGTH = {
  [CHARACTERISTIC_HEART_RATE]: 4,
  [CHARACTERISTIC_BATTERY_LEVEL]: 3,
  [CHARACTERISTIC_STEP_COUNT]: 8,
  [CHARACTERISTIC_DEVICE_STATUS]: 3,
  // 0, not a fixed byte count: Control Point is protobuf now, a
  // self-describing variable-length format — ControlResponse.decode()
  // itself is the real validator (throws on truncated/malformed wire
  // bytes), not a hand-counted minimum this map can express correctly.
  [CHARACTERISTIC_CONTROL_POINT]: 0,
}

/**
 * Decodes one full frame (characteristic-ID byte + payload) into a typed
 * reading. Throws ProtocolDecodeError on an unknown characteristic ID or a
 * too-short payload — never returns a partially-decoded/garbage object.
 */
export function decode(frame) {
  if (frame.length < CHARACTERISTIC_ID_SIZE) {
    throw new ProtocolDecodeError('empty frame')
  }
  const characteristicId = frame[0]
  const minLength = MIN_PAYLOAD_LENGTH[characteristicId]
  if (minLength === undefined) {
    throw new ProtocolDecodeError(`unknown characteristic id: ${characteristicId}`)
  }
  const payloadLength = frame.length - CHARACTERISTIC_ID_SIZE
  if (payloadLength < minLength) {
    throw new ProtocolDecodeError(
      `truncated payload for characteristic ${characteristicId}: got ${payloadLength}, need ${minLength}`,
    )
  }

  // Control Point is protobuf (self-describing bytes, no DataView offset
  // math needed); everything else is still the hand-packed layout a
  // DataView suits.
  if (characteristicId === CHARACTERISTIC_CONTROL_POINT) {
    return decodeControlResponse(
      new Uint8Array(frame.buffer, frame.byteOffset + CHARACTERISTIC_ID_SIZE, payloadLength),
    )
  }

  const view = new DataView(frame.buffer, frame.byteOffset + CHARACTERISTIC_ID_SIZE, payloadLength)
  switch (characteristicId) {
    case CHARACTERISTIC_HEART_RATE:
      return decodeHeartRate(view)
    case CHARACTERISTIC_BATTERY_LEVEL:
      return decodeBatteryLevel(view)
    case CHARACTERISTIC_STEP_COUNT:
      return decodeStepCount(view)
    case CHARACTERISTIC_DEVICE_STATUS:
      return decodeDeviceStatus(view)
    default:
      // Unreachable: minLength lookup above already validated the ID.
      throw new ProtocolDecodeError(`unknown characteristic id: ${characteristicId}`)
  }
}

function frame(characteristicId, payload) {
  const bytes = new Uint8Array(CHARACTERISTIC_ID_SIZE + payload.length)
  bytes[0] = characteristicId
  bytes.set(payload, CHARACTERISTIC_ID_SIZE)
  if (bytes.length > MTU) {
    throw new PayloadTooLargeError(`${bytes.length} bytes exceeds MTU=${MTU}`)
  }
  return bytes
}

/**
 * Encodes a Control Point write as a protobuf ControlCommand
 * (proto/control.proto), framed with the characteristic ID — the
 * inverse of what ble_gatt_profile.c's write_control_point expects on
 * the firmware side. Each function below sets exactly one oneof field;
 * the oneof's field number is this project's "opcode" by construction
 * (see control.proto's own header comment), so there's no separate
 * generic "encodeControlWrite(opcode, params)" helper anymore the way
 * the hand-rolled codec had one — each command's shape is now real
 * protobuf structure, not a raw byte offset convention only this file
 * and the firmware needed to agree on by hand.
 */
export function encodeSetPlaybackSpeed(multiplier) {
  const payload = ControlCommand.encode({ setPlaybackSpeed: { multiplier } }).finish()
  return frame(CHARACTERISTIC_CONTROL_POINT, payload)
}

export function encodeRequestSync() {
  const payload = ControlCommand.encode({ requestSync: {} }).finish()
  return frame(CHARACTERISTIC_CONTROL_POINT, payload)
}

export function encodeOtaStub(version) {
  const payload = ControlCommand.encode({ otaStub: { version } }).finish()
  return frame(CHARACTERISTIC_CONTROL_POINT, payload)
}

export function encodeSetActivityMode(mode) {
  const code = ACTIVITY_MODE_CODES[mode]
  if (code === undefined) {
    throw new RangeError(`unknown activity mode: ${mode}`)
  }
  const payload = ControlCommand.encode({ setActivityMode: { mode: code } }).finish()
  return frame(CHARACTERISTIC_CONTROL_POINT, payload)
}
