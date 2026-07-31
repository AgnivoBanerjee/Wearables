/**
 * Binary GATT wire encoding/decoding — mirrors
 * firmware-simulator/adapters/gatt_codec.py byte-for-byte (same
 * characteristic IDs, same struct layouts, same opcodes). Duplicated
 * intentionally rather than shared: a real device's C firmware and a real
 * phone SDK are two independent implementations of one spec, not one
 * codebase — this is that split, just with Python standing in for C.
 *
 * This is the SDK's adapter: it translates raw bytes into the shapes
 * domain/models.js defines, the same relationship gatt_codec.py has with
 * domain/models.py on the firmware side. Pure — no I/O, no transport, no
 * WebSocket — but "no side effects" doesn't make it domain; the reason
 * this file would ever need to change is "the wire format changed," not
 * "a business rule changed," which is what puts it here instead.
 *
 * `ts` is not stamped here — the GATT profile (docs/03 §4.1) never
 * encodes a timestamp, matching real BLE (a phone timestamps on arrival;
 * it doesn't trust a device wall-clock it can't verify). That stamping
 * happens in application/WearableClient.js at the point a decoded
 * reading is about to be emitted, not during wire translation.
 */
import { heartRateReading, batteryLevelReading, stepCountReading, statusChangeReading } from '../domain/models.js'
import { PayloadTooLargeError, ProtocolDecodeError } from '../errors.js'

export const CHARACTERISTIC_HEART_RATE = 0x01
export const CHARACTERISTIC_BATTERY_LEVEL = 0x02
export const CHARACTERISTIC_STEP_COUNT = 0x03
export const CHARACTERISTIC_DEVICE_STATUS = 0x04
export const CHARACTERISTIC_CONTROL_POINT = 0x05

// Usable bytes after BLE's 3-byte ATT header on the default (un-negotiated)
// 23-byte MTU — same ceiling firmware-simulator's gatt_codec.py enforces.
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

const RESULT_OK = 0x00

const CHARACTERISTIC_ID_SIZE = 1
const OPCODE_SIZE = 1
const FLOAT_SIZE = 4 // sizeof a packed <f, matches gatt_codec.py's struct.calcsize("<f")
const LENGTH_PREFIX_SIZE = 1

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

// Real bug caught live: `new TextDecoder('utf-8').decode(...)` works fine
// in a browser (companion-app) and under Node (this file's own vitest
// suite), but Hermes — React Native's JS engine — has no built-in
// TextDecoder at all, so this threw `Property 'TextDecoder' doesn't
// exist` the moment a real Control Point response notification (the only
// caller) reached it on a physical device, silently dropping every
// response and leaving WearableClient's sendControl() to time out even
// though the command itself had already taken effect on the real
// hardware. A small hand-rolled decoder avoids pulling in a polyfill
// package (`text-encoding` et al.) for a handful of short diagnostic
// strings, matching this project's existing base64-codec precedent
// (BleTransportNative.js) of hand-rolling rather than adding a dependency
// for something this small. Full multi-byte UTF-8, not an ASCII-only
// shortcut, even though every real message this protocol actually sends
// (gatt_codec.py's `.encode("utf-8")` counterpart) happens to be ASCII —
// matching the wire format's actual documented contract, not just what's
// convenient for today's messages.
function decodeUtf8(bytes) {
  let result = ''
  let i = 0
  while (i < bytes.length) {
    const byte1 = bytes[i++]
    if (byte1 < 0x80) {
      result += String.fromCharCode(byte1)
    } else if ((byte1 & 0xe0) === 0xc0 && i < bytes.length) {
      const byte2 = bytes[i++]
      result += String.fromCharCode(((byte1 & 0x1f) << 6) | (byte2 & 0x3f))
    } else if ((byte1 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const byte2 = bytes[i++]
      const byte3 = bytes[i++]
      result += String.fromCharCode(((byte1 & 0x0f) << 12) | ((byte2 & 0x3f) << 6) | (byte3 & 0x3f))
    } else if ((byte1 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const byte2 = bytes[i++]
      const byte3 = bytes[i++]
      const byte4 = bytes[i++]
      const codepoint =
        ((byte1 & 0x07) << 18) | ((byte2 & 0x3f) << 12) | ((byte3 & 0x3f) << 6) | (byte4 & 0x3f)
      result += String.fromCodePoint(codepoint)
    } else {
      result += '�' // invalid/truncated sequence
    }
  }
  return result
}

function decodeControlResponse(view, payloadLength) {
  // payload: opcode(u8) + result_code(u8) + msg_len(u8) + msg_bytes...
  const opcode = view.getUint8(0)
  const success = view.getUint8(1) === RESULT_OK
  const msgLen = view.getUint8(2)
  const headerSize = OPCODE_SIZE + 1 + LENGTH_PREFIX_SIZE
  if (payloadLength < headerSize + msgLen) {
    throw new ProtocolDecodeError('control response message truncated')
  }
  const msgBytes = new Uint8Array(view.buffer, view.byteOffset + headerSize, msgLen)
  const message = decodeUtf8(msgBytes)
  return { type: 'controlResponse', opcode, success, message }
}

const MIN_PAYLOAD_LENGTH = {
  [CHARACTERISTIC_HEART_RATE]: 4,
  [CHARACTERISTIC_BATTERY_LEVEL]: 3,
  [CHARACTERISTIC_STEP_COUNT]: 8,
  [CHARACTERISTIC_DEVICE_STATUS]: 3,
  [CHARACTERISTIC_CONTROL_POINT]: 3,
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
    case CHARACTERISTIC_CONTROL_POINT:
      return decodeControlResponse(view, payloadLength)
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
 * Encodes a Control Point write: [opcode][opcode-specific params...],
 * framed with the characteristic ID — the inverse of what
 * gatt_codec.decode_control_write expects on the firmware side.
 */
export function encodeControlWrite(opcode, params = new Uint8Array(0)) {
  const payload = new Uint8Array(OPCODE_SIZE + params.length)
  payload[0] = opcode
  payload.set(params, OPCODE_SIZE)
  return frame(CHARACTERISTIC_CONTROL_POINT, payload)
}

export function encodeSetPlaybackSpeed(multiplier) {
  const params = new Uint8Array(FLOAT_SIZE)
  new DataView(params.buffer).setFloat32(0, multiplier, true)
  return encodeControlWrite(OPCODE_SET_PLAYBACK_SPEED, params)
}

export function encodeRequestSync() {
  return encodeControlWrite(OPCODE_REQUEST_SYNC)
}

export function encodeOtaStub(version) {
  const versionBytes = new TextEncoder().encode(version)
  const params = new Uint8Array(LENGTH_PREFIX_SIZE + versionBytes.length)
  params[0] = versionBytes.length
  params.set(versionBytes, LENGTH_PREFIX_SIZE)
  return encodeControlWrite(OPCODE_OTA_STUB, params)
}

export function encodeSetActivityMode(mode) {
  const code = ACTIVITY_MODE_CODES[mode]
  if (code === undefined) {
    throw new RangeError(`unknown activity mode: ${mode}`)
  }
  return encodeControlWrite(OPCODE_SET_ACTIVITY_MODE, new Uint8Array([code]))
}
