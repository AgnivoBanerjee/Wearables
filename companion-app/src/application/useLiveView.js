import { useEffect, useReducer, useRef } from 'react'
import { initialLiveViewState, liveViewReducer } from '../domain/liveViewState'
import { createReadingBatcher } from '../domain/readingBatcher'

const FLUSH_INTERVAL_MS = 5000

/**
 * The use case: ticks live readings into domain state, forwards them to
 * the backend in the background, and hydrates from the last-known backend
 * snapshot on load. Imports domain (liveViewState, readingBatcher) directly
 * — application depending on domain is expected, same as SamplingUseCase
 * constructing a ReadingBuffer directly in the firmware simulator. Only
 * true I/O ports (./ports.js) are injected, since those are what actually
 * vary by adapter (WebSocket today, BLE later); delivery/App.jsx is the
 * composition root that decides which concrete adapters to inject.
 *
 * @param {boolean} shouldConnect
 * @param {{
 *   deviceId: string,
 *   simulatorUrl: string,
 *   deviceConnection: import('./ports').DeviceConnection,
 *   backendClient: import('./ports').BackendClient,
 * }} deps
 */
export function useLiveView(shouldConnect, { deviceId, simulatorUrl, deviceConnection, backendClient }) {
  const [state, dispatch] = useReducer(liveViewReducer, initialLiveViewState)
  const disconnectRef = useRef(null)

  useEffect(() => {
    if (!shouldConnect) return undefined

    let cancelled = false
    backendClient.getLatestReadings(deviceId).then((snapshot) => {
      if (!cancelled) dispatch({ type: 'hydrated', snapshot })
    })

    const batcher = createReadingBatcher()
    const flushTimer = setInterval(() => {
      const batch = batcher.flush()
      if (batch.length > 0) backendClient.postReadings(deviceId, batch)
    }, FLUSH_INTERVAL_MS)

    disconnectRef.current = deviceConnection(simulatorUrl, {
      onReading: (reading) => {
        dispatch({ type: 'reading-received', reading })
        batcher.push(reading)
      },
      onStatusChange: (status) => dispatch({ type: 'status-changed', status }),
    })

    return () => {
      cancelled = true
      clearInterval(flushTimer)
      disconnectRef.current?.()
    }
  }, [shouldConnect, deviceId, simulatorUrl, deviceConnection, backendClient])

  return state
}
