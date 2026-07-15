import { useEffect, useReducer, useRef } from 'react'
import { connect } from '../adapters/websocketDeviceConnection'
import { initialLiveViewState, liveViewReducer } from './liveViewState'

const SIMULATOR_WS_URL = import.meta.env.VITE_SIMULATOR_WS_URL || 'ws://localhost:8765'

/**
 * Thin hook gluing the WebSocketDeviceConnection adapter to the
 * liveViewState reducer — the only place both are imported together.
 */
export function useLiveView(shouldConnect) {
  const [state, dispatch] = useReducer(liveViewReducer, initialLiveViewState)
  const disconnectRef = useRef(null)

  useEffect(() => {
    if (!shouldConnect) return undefined

    disconnectRef.current = connect(SIMULATOR_WS_URL, {
      onReading: (reading) => dispatch({ type: 'reading-received', reading }),
      onStatusChange: (status) => dispatch({ type: 'status-changed', status }),
    })

    return () => disconnectRef.current?.()
  }, [shouldConnect])

  return state
}
