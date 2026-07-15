import { useEffect, useReducer, useRef } from 'react'
import { getLatestReadings, postReadings } from '../adapters/backendClient'
import { createReadingBatcher } from '../adapters/readingBatcher'
import { connect } from '../adapters/websocketDeviceConnection'
import { initialLiveViewState, liveViewReducer } from './liveViewState'

const SIMULATOR_WS_URL = import.meta.env.VITE_SIMULATOR_WS_URL || 'ws://localhost:8765'
const DEVICE_ID = import.meta.env.VITE_SIM_DEVICE_ID || 'sim-device-001'
const FLUSH_INTERVAL_MS = 5000

/**
 * Thin hook gluing two adapters to the liveViewState reducer:
 * WebSocketDeviceConnection for live data (unchanged from M1), and
 * BackendClient for persistence — hydrating from the last-known backend
 * snapshot on load, and forwarding readings there in the background so
 * they survive past this browser session (docs/09 §7).
 */
export function useLiveView(shouldConnect) {
  const [state, dispatch] = useReducer(liveViewReducer, initialLiveViewState)
  const disconnectRef = useRef(null)

  useEffect(() => {
    if (!shouldConnect) return undefined

    let cancelled = false
    getLatestReadings(DEVICE_ID).then((snapshot) => {
      if (!cancelled) dispatch({ type: 'hydrated', snapshot })
    })

    const batcher = createReadingBatcher()
    const flushTimer = setInterval(() => {
      const batch = batcher.flush()
      if (batch.length > 0) postReadings(DEVICE_ID, batch)
    }, FLUSH_INTERVAL_MS)

    disconnectRef.current = connect(SIMULATOR_WS_URL, {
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
  }, [shouldConnect])

  return state
}
