/**
 * BleTransport — implements the Transport port (../application/ports.js)
 * over the real Web Bluetooth API, connecting to an actual peripheral
 * running firmware-esp32/'s GATT profile instead of the mock WebSocket
 * transport MockTransport.js talks to. Same port, same WearableClient,
 * same protocol.js decode/encode functions — only this file is new.
 *
 * Web Bluetooth is central-side only (this SDK's whole job): it's only
 * available in Chromium-based browsers — Chrome/Edge on desktop and
 * Android — not Safari/iOS, which has no Web Bluetooth support at all.
 * `navigator.bluetooth.requestDevice()` must also be called from a real
 * user gesture (a click), unlike MockTransport's connect(), which can
 * fire from anywhere — this constrains how `connect()` gets invoked from
 * a composition root (can't auto-connect on page load the way the mock
 * transport does).
 *
 * NOT YET VERIFIED AGAINST REAL HARDWARE: written against the Web
 * Bluetooth spec and the exact byte layout/UUIDs already flashed onto
 * the ESP32 (adapters/ble_gatt_server.c), matching this project's own
 * "manual verification is mandatory, not optional" standard — but this
 * needs a real run against the real board in Chrome before it's trusted,
 * the same way the ESP32 firmware itself was flagged not-yet-verified
 * until it was actually flashed and scanned.
 */
import {
  decode,
  encodeSetPlaybackSpeed,
  encodeRequestSync,
  encodeOtaStub,
  encodeSetActivityMode,
  CHARACTERISTIC_HEART_RATE,
  CHARACTERISTIC_BATTERY_LEVEL,
  CHARACTERISTIC_STEP_COUNT,
  CHARACTERISTIC_DEVICE_STATUS,
  CHARACTERISTIC_CONTROL_POINT,
} from './protocol.js'
import { ConnectionError, TimeoutError } from '../errors.js'
import {
  HEART_RATE_SERVICE,
  HEART_RATE_MEASUREMENT,
  BATTERY_SERVICE,
  BATTERY_LEVEL,
  WEARABLE_ACTIVITY_SERVICE,
  STEP_COUNT_CHARACTERISTIC,
  DEVICE_STATUS_CHARACTERISTIC,
  CONTROL_POINT_CHARACTERISTIC,
} from './bleUuids.js'

// Real BLE connect + service discovery is a multi-step radio negotiation,
// not an instant WebSocket open — generous relative to MockTransport's
// implicit near-instant connect.
const CONNECT_TIMEOUT_MS = 8000

const CONTROL_ENCODERS = {
  setPlaybackSpeed: (params) => encodeSetPlaybackSpeed(params.multiplier),
  requestSync: () => encodeRequestSync(),
  otaStub: (params) => encodeOtaStub(params.version),
  setActivityMode: (params) => encodeSetActivityMode(params.mode),
}

/** @returns {import('../application/ports').Transport} */
export function createBleTransport() {
  let device = null
  let controlChar = null
  let notificationCallback = null
  let disconnectCallback = null

  // Synthesizes the same [characteristic_id][payload] shape protocol.js's
  // decode() already expects from the mock transport. Real BLE has no
  // such byte on the wire — each characteristic already fires its own
  // `characteristicvaluechanged` event, so this adapter already knows
  // which characteristic a value is for, out-of-band, from the
  // subscription itself. Synthesizing the prefix here (rather than
  // restructuring decode() into per-characteristic entry points) keeps
  // protocol.js — already covered by its own tests — completely unchanged.
  function toFrame(characteristicId, dataView) {
    const bytes = new Uint8Array(1 + dataView.byteLength)
    bytes[0] = characteristicId
    bytes.set(new Uint8Array(dataView.buffer, dataView.byteOffset, dataView.byteLength), 1)
    return bytes
  }

  function onValueChanged(characteristicId) {
    return (event) => {
      if (!notificationCallback) return
      let reading
      try {
        reading = decode(toFrame(characteristicId, event.target.value))
      } catch {
        return // malformed frame: dropped, same as MockTransport does for a lost packet
      }
      notificationCallback(reading)
    }
  }

  async function subscribe(characteristic, characteristicId) {
    await characteristic.startNotifications()
    characteristic.addEventListener('characteristicvaluechanged', onValueChanged(characteristicId))
  }

  return {
    async connect(deviceId) {
      if (typeof navigator === 'undefined' || !navigator.bluetooth) {
        throw new ConnectionError(
          'Web Bluetooth is not available in this browser — use Chrome or Edge on desktop or Android',
        )
      }

      const connectPromise = (async () => {
        // deviceId is used as an exact-name filter — unlike MockTransport,
        // where deviceId was accepted but unused (the mock has exactly one
        // device behind a fixed URL), this is where it actually matters:
        // which real, nearby peripheral to pick. Matches the complete
        // local name firmware-esp32/main.c advertises (DEVICE_NAME,
        // currently "sim-device-001").
        device = await navigator.bluetooth.requestDevice({
          filters: [{ name: deviceId }],
          optionalServices: [HEART_RATE_SERVICE, BATTERY_SERVICE, WEARABLE_ACTIVITY_SERVICE],
        })
        device.addEventListener('gattserverdisconnected', () => {
          if (disconnectCallback) disconnectCallback()
        })

        const server = await device.gatt.connect()

        const heartRateService = await server.getPrimaryService(HEART_RATE_SERVICE)
        const heartRateChar = await heartRateService.getCharacteristic(HEART_RATE_MEASUREMENT)
        await subscribe(heartRateChar, CHARACTERISTIC_HEART_RATE)

        const batteryService = await server.getPrimaryService(BATTERY_SERVICE)
        const batteryChar = await batteryService.getCharacteristic(BATTERY_LEVEL)
        await subscribe(batteryChar, CHARACTERISTIC_BATTERY_LEVEL)

        const activityService = await server.getPrimaryService(WEARABLE_ACTIVITY_SERVICE)

        const stepChar = await activityService.getCharacteristic(STEP_COUNT_CHARACTERISTIC)
        await subscribe(stepChar, CHARACTERISTIC_STEP_COUNT)

        const statusChar = await activityService.getCharacteristic(DEVICE_STATUS_CHARACTERISTIC)
        await subscribe(statusChar, CHARACTERISTIC_DEVICE_STATUS)

        controlChar = await activityService.getCharacteristic(CONTROL_POINT_CHARACTERISTIC)
        await subscribe(controlChar, CHARACTERISTIC_CONTROL_POINT)
      })()

      const timeout = new Promise((_, reject) =>
        setTimeout(
          () => reject(new TimeoutError(`no connection to ${deviceId} within ${CONNECT_TIMEOUT_MS}ms`)),
          CONNECT_TIMEOUT_MS,
        ),
      )
      await Promise.race([connectPromise, timeout])
    },

    async disconnect() {
      if (device?.gatt?.connected) {
        device.gatt.disconnect()
      }
    },

    async write(command) {
      if (!controlChar) throw new ConnectionError('not connected')
      const encode = CONTROL_ENCODERS[command.name]
      if (!encode) throw new Error(`unknown control command: ${command.name}`)
      // encodeControlWrite() frames with the mock transport's
      // characteristic-ID byte (via protocol.js's frame() helper) — strip
      // it back off here, since real BLE addresses the Control Point
      // characteristic directly by its GATT handle, not by a leading byte
      // in the payload (see ble_gatt_server.c's access_control_point,
      // which reads raw[0] as the opcode, not a characteristic ID).
      const framed = encode(command.params ?? {})
      await controlChar.writeValueWithoutResponse(framed.slice(1))
    },

    onNotification(callback) {
      notificationCallback = callback
    },

    onDisconnect(callback) {
      disconnectCallback = callback
    },
  }
}
