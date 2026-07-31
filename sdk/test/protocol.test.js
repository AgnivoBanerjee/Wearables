import { describe, expect, it } from 'vitest'
import {
  CHARACTERISTIC_BATTERY_LEVEL,
  CHARACTERISTIC_CONTROL_POINT,
  CHARACTERISTIC_DEVICE_STATUS,
  CHARACTERISTIC_HEART_RATE,
  CHARACTERISTIC_STEP_COUNT,
  MTU,
  OPCODE_OTA_STUB,
  OPCODE_REQUEST_SYNC,
  OPCODE_SET_ACTIVITY_MODE,
  OPCODE_SET_PLAYBACK_SPEED,
  decode,
  encodeControlWrite,
  encodeOtaStub,
  encodeRequestSync,
  encodeSetActivityMode,
  encodeSetPlaybackSpeed,
} from '../src/adapters/protocol.js'
import { PayloadTooLargeError, ProtocolDecodeError } from '../src/errors.js'

function frame(characteristicId, ...bytes) {
  return new Uint8Array([characteristicId, ...bytes])
}

function u16(n) {
  return [n & 0xff, (n >> 8) & 0xff]
}

function i16(n) {
  const view = new DataView(new ArrayBuffer(2))
  view.setInt16(0, n, true)
  return [view.getUint8(0), view.getUint8(1)]
}

function u32(n) {
  const view = new DataView(new ArrayBuffer(4))
  view.setUint32(0, n, true)
  return [view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3)]
}

describe('decode', () => {
  it('decodes a heart rate frame', () => {
    const f = frame(CHARACTERISTIC_HEART_RATE, 0, 74, ...u16(12))
    expect(decode(f)).toEqual({ type: 'heartRate', bpm: 74, seq: 12 })
  })

  it('decodes a battery level frame', () => {
    const f = frame(CHARACTERISTIC_BATTERY_LEVEL, 82, ...u16(5))
    expect(decode(f)).toEqual({ type: 'batteryLevel', percent: 82, isLow: false, seq: 5 })
  })

  it('marks battery as low at or below 15%', () => {
    const f = frame(CHARACTERISTIC_BATTERY_LEVEL, 15, ...u16(0))
    expect(decode(f).isLow).toBe(true)
  })

  it('decodes a step count frame, including a negative delta', () => {
    const f = frame(CHARACTERISTIC_STEP_COUNT, ...u32(3214), ...i16(-3), ...u16(7))
    expect(decode(f)).toEqual({ type: 'stepCount', cumulative: 3214, delta: -3, seq: 7 })
  })

  it('decodes a device status frame', () => {
    const f = frame(CHARACTERISTIC_DEVICE_STATUS, 3, ...u16(3))
    expect(decode(f)).toEqual({ type: 'statusChange', status: 'STREAMING', seq: 3 })
  })

  it('rejects an unknown device status code', () => {
    const f = frame(CHARACTERISTIC_DEVICE_STATUS, 99, ...u16(0))
    expect(() => decode(f)).toThrow(ProtocolDecodeError)
  })

  it('decodes a control response frame', () => {
    const message = 'speed=60x'
    const messageBytes = Array.from(new TextEncoder().encode(message))
    const f = frame(CHARACTERISTIC_CONTROL_POINT, OPCODE_SET_PLAYBACK_SPEED, 0x00, messageBytes.length, ...messageBytes)
    expect(decode(f)).toEqual({
      type: 'controlResponse',
      opcode: OPCODE_SET_PLAYBACK_SPEED,
      success: true,
      message,
    })
  })

  // Real bug caught live on a physical device: this decode path originally
  // used `new TextDecoder('utf-8').decode(...)`, which doesn't exist at all
  // in Hermes (React Native's JS engine) — every previous test here ran
  // under Node (which does have a real TextDecoder), so this never failed
  // until a real Control Point response reached it on-device. Fixed with a
  // hand-rolled decodeUtf8; this test specifically exercises 2-byte and
  // 3-byte UTF-8 sequences (not just the ASCII every real message in this
  // protocol actually sends) so a regression to something ASCII-only
  // would be caught even though it'd still pass the test above.
  it('decodes a control response message containing multi-byte UTF-8 characters', () => {
    const message = 'café 日'
    const messageBytes = Array.from(new TextEncoder().encode(message))
    const f = frame(CHARACTERISTIC_CONTROL_POINT, OPCODE_SET_PLAYBACK_SPEED, 0x00, messageBytes.length, ...messageBytes)
    expect(decode(f)).toEqual({
      type: 'controlResponse',
      opcode: OPCODE_SET_PLAYBACK_SPEED,
      success: true,
      message,
    })
  })

  it('rejects an unknown characteristic id', () => {
    expect(() => decode(new Uint8Array([0xff, 0, 0, 0]))).toThrow(ProtocolDecodeError)
  })

  it('rejects an empty frame', () => {
    expect(() => decode(new Uint8Array([]))).toThrow(ProtocolDecodeError)
  })

  it('rejects a truncated heart rate payload', () => {
    expect(() => decode(new Uint8Array([CHARACTERISTIC_HEART_RATE, 0, 74]))).toThrow(ProtocolDecodeError)
  })

  it('rejects a control response claiming a longer message than provided', () => {
    const f = frame(CHARACTERISTIC_CONTROL_POINT, OPCODE_SET_PLAYBACK_SPEED, 0x00, 10, 0x61, 0x62)
    expect(() => decode(f)).toThrow(ProtocolDecodeError)
  })
})

describe('encode (control writes)', () => {
  it('encodes set-playback-speed with a 4-byte float param', () => {
    const bytes = encodeSetPlaybackSpeed(60.0)
    expect(bytes[0]).toBe(CHARACTERISTIC_CONTROL_POINT)
    expect(bytes[1]).toBe(OPCODE_SET_PLAYBACK_SPEED)
    const multiplier = new DataView(bytes.buffer, bytes.byteOffset + 2, 4).getFloat32(0, true)
    expect(multiplier).toBeCloseTo(60.0)
  })

  it('encodes request-sync with no params', () => {
    const bytes = encodeRequestSync()
    expect(Array.from(bytes)).toEqual([CHARACTERISTIC_CONTROL_POINT, OPCODE_REQUEST_SYNC])
  })

  it('encodes ota-stub with a length-prefixed version string', () => {
    const bytes = encodeOtaStub('1.2.3')
    expect(bytes[0]).toBe(CHARACTERISTIC_CONTROL_POINT)
    expect(bytes[1]).toBe(OPCODE_OTA_STUB)
    expect(bytes[2]).toBe(5)
    expect(new TextDecoder().decode(bytes.slice(3))).toBe('1.2.3')
  })

  it('rejects a payload that would exceed the MTU', () => {
    const hugeParams = new Uint8Array(MTU)
    expect(() => encodeControlWrite(OPCODE_OTA_STUB, hugeParams)).toThrow(PayloadTooLargeError)
  })

  it('encodes set-activity-mode as a single mode-code byte', () => {
    const bytes = encodeSetActivityMode('workout')
    expect(Array.from(bytes)).toEqual([CHARACTERISTIC_CONTROL_POINT, OPCODE_SET_ACTIVITY_MODE, 1])
  })

  it('rejects an unknown activity mode', () => {
    expect(() => encodeSetActivityMode('nap')).toThrow(RangeError)
  })
})
