/**
 * Adapter implementing the DeviceConnection port (@wearables-poc/companion-core's
 * application/ports.js) via the SDK's WearableClient + createBleTransportNative
 * — the real-BLE counterpart to companion-app's wearableClientDeviceConnection.js
 * (which uses createMockTransport). Same translation job: WearableClient's
 * five typed events become the onReading({characteristic, ...}) /
 * onStatusChange(status) shape useLiveView expects, so companion-core
 * never has to know the SDK — let alone react-native-ble-manager — exists.
 *
 * createBleTransportNative is imported from the SDK's dedicated subpath
 * export, not the shared barrel (@wearables-poc/sdk) — see
 * sdk/src/adapters/BleTransportNative.js's own header comment for why:
 * the barrel is also imported by the plain web app, which must never need
 * to resolve react-native-ble-manager.
 */
import { WearableClient } from '@wearables-poc/sdk'
import { createBleTransportNative } from '@wearables-poc/sdk/src/adapters/BleTransportNative.js'
import { pushDebugLog } from '../debugLog'
import { requestBlePermissions } from './requestBlePermissions'

const DEVICE_STATUS_TO_APP_STATUS = {
  STREAMING: 'connected',
  CONNECTED: 'connecting',
  ADVERTISING: 'connecting',
  RECONNECTING: 'reconnecting',
}

/** @returns {import('@wearables-poc/companion-core/src/application/ports').DeviceConnection} */
export function createNativeDeviceConnection() {
  return function connect(deviceId, { onReading, onStatusChange }) {
    const transport = createBleTransportNative(pushDebugLog)
    const client = new WearableClient({ transport })
    let cancelled = false

    client.on('heartRate', (r) => onReading({ characteristic: 'heart_rate', value: r.bpm, ts: r.ts }))
    client.on('stepCount', (r) =>
      onReading({ characteristic: 'step_count', cumulative: r.cumulative, delta: r.delta, ts: r.ts }),
    )
    client.on('batteryLevel', (r) => onReading({ characteristic: 'battery_level', percent: r.percent, ts: r.ts }))
    client.on('statusChange', (status) => onStatusChange(DEVICE_STATUS_TO_APP_STATUS[status] ?? 'connecting'))
    client.on('disconnected', () => onStatusChange('disconnected'))

    onStatusChange('connecting')
    pushDebugLog('connect() called')
    requestBlePermissions()
      .then((granted) => {
        pushDebugLog(`permissions granted: ${granted}`)
        if (cancelled) return
        if (!granted) {
          onStatusChange('disconnected')
          return
        }
        return client.connect(deviceId)
      })
      .then(() => {
        if (!cancelled) pushDebugLog('client.connect() resolved OK')
      })
      // Previously swallowed the real error entirely — a real gap: there
      // was no way to tell "wrong Bluetooth state" from "device not found"
      // from "GATT discovery failed" apart from the generic 'disconnected'
      // status the UI shows either way. Surfacing the actual error text
      // doesn't change app behavior, but makes failures diagnosable.
      .catch((err) => {
        pushDebugLog(`connect FAILED: ${err?.message ?? String(err)}`)
        onStatusChange('disconnected')
      })

    return {
      disconnect() {
        cancelled = true
        client.disconnect()
      },
      sendControl(name, params) {
        return client.sendControl(name, params)
      },
    }
  }
}
