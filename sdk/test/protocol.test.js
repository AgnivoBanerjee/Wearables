import { describe, expect, it } from 'vitest'
import {
  CHARACTERISTIC_BATTERY_LEVEL,
  CHARACTERISTIC_CONTROL_POINT,
  CHARACTERISTIC_DEVICE_STATUS,
  CHARACTERISTIC_HEART_RATE,
  CHARACTERISTIC_STEP_COUNT,
  MTU,
  OPCODE_SET_PLAYBACK_SPEED,
  decode,
  encodeOtaStub,
  encodeRequestSync,
  encodeSetActivityMode,
  encodeSetPlaybackSpeed,
} from '../src/adapters/protocol.js'
import { wearable } from '../src/adapters/control.pb.js'
import { PayloadTooLargeError, ProtocolDecodeError } from '../src/errors.js'

const { ControlCommand, ControlResponse, ActivityMode } = wearable.control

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

// Builds a real protobuf-encoded ControlResponse frame — the same
// generated encoder Control Point writes use, mirroring what the real
// firmware (nanopb, C) independently encodes on the wire, not a
// hand-rolled byte layout.
function controlResponseFrame(opcode, success, message) {
  const payload = ControlResponse.encode({ opcode, success, message }).finish()
  return new Uint8Array([CHARACTERISTIC_CONTROL_POINT, ...payload])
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

  it('decodes a protobuf-encoded control response frame', () => {
    const f = controlResponseFrame(OPCODE_SET_PLAYBACK_SPEED, true, 'speed=60x')
    expect(decode(f)).toEqual({
      type: 'controlResponse',
      opcode: OPCODE_SET_PLAYBACK_SPEED,
      success: true,
      message: 'speed=60x',
    })
  })

  // protobufjs decodes UTF-8 itself (util/utf8.js), not via the global
  // TextDecoder for short strings — this test exercises multi-byte
  // sequences (not just the ASCII every real message in this protocol
  // actually sends) so a regression wouldn't hide behind an ASCII-only
  // fast path. This is also the reason companion-app-native/index.js
  // still carries a TextDecoder polyfill even though this file no longer
  // hand-rolls UTF-8 decoding itself: protobufjs's own utf8.js
  // unconditionally constructs a TextDecoder at module load for its
  // long-string path, so simply importing the SDK would throw under
  // Hermes without it.
  it('decodes a control response message containing multi-byte UTF-8 characters', () => {
    const f = controlResponseFrame(OPCODE_SET_PLAYBACK_SPEED, true, 'café 日')
    expect(decode(f)).toEqual({
      type: 'controlResponse',
      opcode: OPCODE_SET_PLAYBACK_SPEED,
      success: true,
      message: 'café 日',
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

  // Hand-crafted protobuf wire bytes, not the old hand-rolled codec's
  // [opcode][result][msg_len][msg_bytes]: field 3 (message, wire type 2 =
  // length-delimited) tagged 0x1a, claiming a 10-byte string with only 2
  // bytes actually following — the protobuf equivalent of "claims a
  // longer message than provided." protobufjs's own Reader throws on the
  // out-of-range read, which decodeControlResponse re-throws as
  // ProtocolDecodeError.
  it('rejects a truncated/malformed control response', () => {
    const f = frame(CHARACTERISTIC_CONTROL_POINT, 0x1a, 10, 0x61, 0x62)
    expect(() => decode(f)).toThrow(ProtocolDecodeError)
  })
})

describe('encode (control writes)', () => {
  it('encodes set-playback-speed as a protobuf ControlCommand', () => {
    const bytes = encodeSetPlaybackSpeed(60.0)
    expect(bytes[0]).toBe(CHARACTERISTIC_CONTROL_POINT)
    const cmd = ControlCommand.decode(bytes.slice(1))
    expect(cmd.command).toBe('setPlaybackSpeed')
    expect(cmd.setPlaybackSpeed.multiplier).toBeCloseTo(60.0)
  })

  it('encodes request-sync with no params', () => {
    const bytes = encodeRequestSync()
    expect(bytes[0]).toBe(CHARACTERISTIC_CONTROL_POINT)
    const cmd = ControlCommand.decode(bytes.slice(1))
    expect(cmd.command).toBe('requestSync')
  })

  it('encodes ota-stub with a version string', () => {
    const bytes = encodeOtaStub('1.2.3')
    expect(bytes[0]).toBe(CHARACTERISTIC_CONTROL_POINT)
    const cmd = ControlCommand.decode(bytes.slice(1))
    expect(cmd.command).toBe('otaStub')
    expect(cmd.otaStub.version).toBe('1.2.3')
  })

  // Unlike the old hand-rolled codec, protobufjs itself has no built-in
  // cap on string length — nanopb's max_size (proto/control.options) is
  // a firmware-only, compile-time C constraint. The SDK's own MTU
  // enforcement (frame()'s bytes.length > MTU check) is what actually
  // catches an oversized control write here, generically, for any
  // command shape — not a per-field length assumption.
  it('rejects a control write payload that would exceed the MTU', () => {
    expect(() => encodeOtaStub('x'.repeat(MTU))).toThrow(PayloadTooLargeError)
  })

  it('encodes set-activity-mode as an ActivityMode enum value', () => {
    const bytes = encodeSetActivityMode('workout')
    expect(bytes[0]).toBe(CHARACTERISTIC_CONTROL_POINT)
    const cmd = ControlCommand.decode(bytes.slice(1))
    expect(cmd.command).toBe('setActivityMode')
    expect(cmd.setActivityMode.mode).toBe(ActivityMode.WORKOUT)
  })

  it('rejects an unknown activity mode', () => {
    expect(() => encodeSetActivityMode('nap')).toThrow(RangeError)
  })
})
