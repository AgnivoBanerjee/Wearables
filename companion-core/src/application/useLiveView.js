import { useCallback, useEffect, useReducer, useRef } from 'react'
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
 * vary by adapter (WebSocket/BLE-web today, native BLE for the RN app,
 * cloud sync tomorrow); each app's own delivery/ composition root decides
 * which concrete adapters to inject — this package doesn't know or care
 * whether its caller renders with react-dom or React Native, since a
 * reducer + a couple of hooks have no rendering-target dependency at all.
 *
 * @param {boolean} shouldConnect
 * @param {{
 *   deviceId: string,
 *   deviceConnection: import('./ports').DeviceConnection,
 *   backendClient: import('./ports').BackendClient,
 * }} deps
 */
export function useLiveView(shouldConnect, { deviceId, deviceConnection, backendClient }) {
  const [state, dispatch] = useReducer(liveViewReducer, initialLiveViewState)
  const connectionRef = useRef(null)

  useEffect(() => {
    if (!shouldConnect) return undefined

    let cancelled = false
    backendClient
      .getLatestReadings(deviceId)
      .then((snapshot) => {
        if (!cancelled) dispatch({ type: 'hydrated', snapshot })
      })
      // A dropped hydration fetch (backend still starting up, a transient
      // Wi-Fi hiccup between a physical phone and the dev machine) must not
      // crash the live view -- the device connection above is the primary
      // data source and works fine without it; hydration is a nice-to-have
      // "last known" backfill, not a dependency. Caught live: an
      // uncaught-rejection RedBox on a real device, from a real network
      // drop -- browsers only ever logged this silently, so it never
      // surfaced on the web app.
      .catch((err) => {
        if (!cancelled) console.warn('useLiveView: hydration fetch failed', err)
      })

    const batcher = createReadingBatcher()
    const flushTimer = setInterval(() => {
      const batch = batcher.flush()
      if (batch.length > 0) {
        // Same reasoning as the hydration catch above: a dropped batch
        // flush should be logged and retried on the next interval (batches
        // are just periodic sync, not the live BLE stream itself), never
        // an unhandled rejection.
        backendClient.postReadings(deviceId, batch).catch((err) => {
          console.warn('useLiveView: postReadings failed', err)
        })
      }
    }, FLUSH_INTERVAL_MS)

    connectionRef.current = deviceConnection(deviceId, {
      onReading: (reading) => {
        dispatch({ type: 'reading-received', reading })
        batcher.push(reading)
      },
      onStatusChange: (status) => dispatch({ type: 'status-changed', status }),
    })

    return () => {
      cancelled = true
      clearInterval(flushTimer)
      connectionRef.current?.disconnect()
      connectionRef.current = null
    }
  }, [shouldConnect, deviceId, deviceConnection, backendClient])

  // A stable function identity regardless of connection state -- callers
  // (e.g. LiveScreen's activity-mode buttons) can hold onto this across
  // renders rather than needing to re-read it from viewState each time.
  // Rejects if called before connect() has run or after disconnect,
  // rather than silently no-op'ing, so a caller can show a real error
  // instead of a button that quietly does nothing.
  const sendControl = useCallback((name, params) => {
    if (!connectionRef.current) return Promise.reject(new Error('not connected'))
    return connectionRef.current.sendControl(name, params)
  }, [])

  return { ...state, sendControl }
}
