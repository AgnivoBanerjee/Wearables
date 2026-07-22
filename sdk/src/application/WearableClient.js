/**
 * WearableClient — the SDK's public facade (docs/12_Technical_PRD_SDK.md §3).
 * Orchestrates a Transport (./ports.js) and the protocol codec
 * (../domain/protocol.js) into the event-based API a consumer actually
 * wants; never touches a WebSocket or any transport detail directly. This
 * is the SDK's "application" layer.
 */
import { decode, encodeOtaStub, encodeRequestSync, encodeSetPlaybackSpeed } from '../domain/protocol.js'
import { TimeoutError } from '../errors.js'

const CONTROL_RESPONSE_TIMEOUT_MS = 3000
const SEQ_MODULUS = 65536 // matches the wire's u16 seq field

const CONTROL_ENCODERS = {
  setPlaybackSpeed: (params) => encodeSetPlaybackSpeed(params.multiplier),
  requestSync: () => encodeRequestSync(),
  otaStub: (params) => encodeOtaStub(params.version),
}

export class WearableClient {
  constructor({ transport } = {}) {
    if (!transport) {
      throw new Error('WearableClient requires a transport')
    }
    this._transport = transport
    this._listeners = { heartRate: [], stepCount: [], batteryLevel: [], statusChange: [], disconnected: [] }
    this._lastSeq = {} // per reading-type gap tracking, e.g. { heartRate: 5 }
    this._pendingControl = null // { resolve, reject, timer } — one in-flight command at a time

    this._transport.onNotification((bytes) => this._handleNotification(bytes))
    this._transport.onDisconnect(() => this._emit('disconnected'))
  }

  on(eventName, callback) {
    if (!this._listeners[eventName]) {
      throw new Error(`unknown event: ${eventName}`)
    }
    this._listeners[eventName].push(callback)
    return this
  }

  async connect(deviceId) {
    await this._transport.connect(deviceId)
  }

  async disconnect() {
    await this._transport.disconnect()
  }

  /**
   * Encodes and writes a Control Point command, resolving with the
   * device's response. Only one command is ever in flight at a time for
   * this POC, so a response is assumed to belong to whichever command is
   * currently pending rather than being matched by opcode.
   */
  async sendControl(commandName, params = {}) {
    const encode = CONTROL_ENCODERS[commandName]
    if (!encode) {
      throw new Error(`unknown control command: ${commandName}`)
    }
    const bytes = encode(params)

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this._pendingControl = null
        reject(new TimeoutError(`no response to ${commandName} within ${CONTROL_RESPONSE_TIMEOUT_MS}ms`))
      }, CONTROL_RESPONSE_TIMEOUT_MS)

      this._pendingControl = { resolve, reject, timer }
      this._transport.write(bytes).catch((err) => {
        clearTimeout(timer)
        this._pendingControl = null
        reject(err)
      })
    })
  }

  _handleNotification(bytes) {
    let reading
    try {
      reading = decode(bytes)
    } catch {
      return // malformed frame: nothing sensible to emit — dropped, same as a lost BLE packet
    }

    if (reading.type === 'controlResponse') {
      this._resolvePendingControl(reading)
      return
    }

    if (reading.type === 'statusChange') {
      this._emit('statusChange', reading.status)
      return
    }

    const { type, seq, ...fields } = reading
    const missedCount = this._trackSeqGap(type, seq)
    this._emit(type, { ...fields, seq, missedCount, ts: Date.now() })
  }

  _trackSeqGap(type, seq) {
    const last = this._lastSeq[type]
    this._lastSeq[type] = seq
    if (last === undefined) return 0
    const expected = (last + 1) % SEQ_MODULUS
    if (seq === expected) return 0
    return seq >= expected ? seq - expected : SEQ_MODULUS - expected + seq
  }

  _resolvePendingControl(response) {
    if (!this._pendingControl) return
    clearTimeout(this._pendingControl.timer)
    this._pendingControl.resolve(response)
    this._pendingControl = null
  }

  _emit(eventName, payload) {
    for (const callback of this._listeners[eventName]) {
      callback(payload)
    }
  }
}
