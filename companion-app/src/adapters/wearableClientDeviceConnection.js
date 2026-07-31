/**
 * Adapter implementing the DeviceConnection port (@wearables-poc/companion-core's
 * application/ports.js) via the SDK's WearableClient instead of a raw
 * WebSocket — this is the
 * whole point of Milestone 3: the app no longer knows the transport is a
 * WebSocket, let alone that it used to speak raw JSON (docs/04 §2).
 *
 * Translates WearableClient's five typed events into the same
 * onReading({characteristic, ...}) / onStatusChange(status) shape
 * websocketDeviceConnection.js used to produce, so
 * application/liveViewState.js never has to know the SDK exists either.
 */
import { WearableClient, createMockTransport } from '@wearables-poc/sdk'

// The device's own logical BLE state (from WearableClient's 'statusChange')
// vs. the app's UI-level connection status are different vocabularies —
// this is the adapter's translation, same job backendClient does for
// reading shapes.
const DEVICE_STATUS_TO_APP_STATUS = {
  STREAMING: 'connected',
  CONNECTED: 'connecting',
  ADVERTISING: 'connecting',
  RECONNECTING: 'reconnecting',
}

/** @returns {import('@wearables-poc/companion-core/src/application/ports').DeviceConnection} */
export function createWearableDeviceConnection({ simulatorUrl }) {
  return function connect(deviceId, { onReading, onStatusChange }) {
    const transport = createMockTransport({ url: simulatorUrl })
    const client = new WearableClient({ transport })

    client.on('heartRate', (r) => onReading({ characteristic: 'heart_rate', value: r.bpm, ts: r.ts }))
    client.on('stepCount', (r) =>
      onReading({ characteristic: 'step_count', cumulative: r.cumulative, delta: r.delta, ts: r.ts }),
    )
    client.on('batteryLevel', (r) => onReading({ characteristic: 'battery_level', percent: r.percent, ts: r.ts }))
    client.on('statusChange', (status) => onStatusChange(DEVICE_STATUS_TO_APP_STATUS[status] ?? 'connecting'))
    client.on('disconnected', () => onStatusChange('disconnected'))

    onStatusChange('connecting')
    client.connect(deviceId).catch(() => onStatusChange('disconnected'))

    return {
      disconnect() {
        client.disconnect()
      },
      sendControl(name, params) {
        return client.sendControl(name, params)
      },
    }
  }
}
