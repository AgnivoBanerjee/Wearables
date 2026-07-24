/**
 * MockTransport — implements the Transport port (../application/ports.js)
 * over a WebSocket talking to the firmware simulator's mock-BLE endpoint.
 * Owns the actual socket, binary framing, and reconnect-with-backoff (the
 * same 500ms→1s→2s→5s schedule the companion app's retired
 * websocketDeviceConnection.js used) — a real BleTransport would need
 * equivalent reconnect logic, so it belongs here, not in WearableClient.
 *
 * Also owns all wire-format translation (./protocol.js): decodes every
 * incoming frame before it ever reaches WearableClient, and encodes every
 * outgoing ControlCommand before sending it. A malformed frame is dropped
 * here, the same as a lost BLE packet — WearableClient never sees it and
 * never sees a raw byte in either direction.
 */
import {
  decode,
  encodeOtaStub,
  encodeRequestSync,
  encodeSetActivityMode,
  encodeSetPlaybackSpeed,
} from './protocol.js'
import { ConnectionError, TimeoutError } from '../errors.js'

const RECONNECT_DELAYS_MS = [500, 1000, 2000, 5000]
const CONNECT_TIMEOUT_MS = 5000

const CONTROL_ENCODERS = {
  setPlaybackSpeed: (params) => encodeSetPlaybackSpeed(params.multiplier),
  requestSync: () => encodeRequestSync(),
  otaStub: (params) => encodeOtaStub(params.version),
  setActivityMode: (params) => encodeSetActivityMode(params.mode),
}

/** @returns {import('../application/ports').Transport} */
export function createMockTransport({ url }) {
  let socket = null
  let notificationCallback = null
  let disconnectCallback = null
  let closedByCaller = false
  let reconnectAttempt = 0
  let reconnectTimer = null

  function openSocket() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url)
      ws.binaryType = 'arraybuffer'

      const connectTimer = setTimeout(() => {
        ws.close()
        reject(new TimeoutError(`no connection to ${url} within ${CONNECT_TIMEOUT_MS}ms`))
      }, CONNECT_TIMEOUT_MS)

      ws.onopen = () => {
        clearTimeout(connectTimer)
        reconnectAttempt = 0
        socket = ws
        resolve()
      }

      ws.onerror = () => {
        clearTimeout(connectTimer)
        reject(new ConnectionError(`failed to connect to ${url}`))
      }

      ws.onmessage = (event) => {
        if (!notificationCallback) return
        let reading
        try {
          reading = decode(new Uint8Array(event.data))
        } catch {
          return // malformed frame: nothing sensible to hand upward — dropped, same as a lost BLE packet
        }
        notificationCallback(reading)
      }

      ws.onclose = () => {
        clearTimeout(connectTimer)
        if (closedByCaller) return
        socket = null
        if (disconnectCallback) disconnectCallback()
        scheduleReconnect()
      }
    })
  }

  function scheduleReconnect() {
    const delay = RECONNECT_DELAYS_MS[Math.min(reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)]
    reconnectAttempt += 1
    reconnectTimer = setTimeout(() => {
      openSocket().catch(() => scheduleReconnect())
    }, delay)
  }

  return {
    // deviceId is accepted for API parity with what a real BleTransport
    // would need (which peripheral to connect to) — unused here since the
    // mock transport has exactly one device behind a fixed URL.
    async connect(_deviceId) {
      closedByCaller = false
      await openSocket()
    },

    async disconnect() {
      closedByCaller = true
      clearTimeout(reconnectTimer)
      socket?.close()
    },

    async write(command) {
      if (!socket) throw new ConnectionError('not connected')
      const encode = CONTROL_ENCODERS[command.name]
      if (!encode) throw new Error(`unknown control command: ${command.name}`)
      socket.send(encode(command.params ?? {}))
    },

    onNotification(callback) {
      notificationCallback = callback
    },

    onDisconnect(callback) {
      disconnectCallback = callback
    },
  }
}
