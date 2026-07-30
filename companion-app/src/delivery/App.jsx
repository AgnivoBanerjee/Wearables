import { useState } from 'react'
import { useLiveView } from '@wearables-poc/companion-core'
import { createBackendClient } from '../adapters/backendClient'
import { createWearableDeviceConnection } from '../adapters/wearableClientDeviceConnection'
import { LiveScreen } from './LiveScreen'
import { Onboarding } from './Onboarding'

// Composition root — the only place that reads env config and imports
// every concrete adapter at once, mirroring firmware-simulator/delivery/
// cli.py and backend/delivery/main.py. Nothing below this file knows
// where config comes from or which adapter it's talking to.
const config = {
  deviceId: import.meta.env.VITE_SIM_DEVICE_ID || 'sim-device-001',
  // Cosmetic only — never used for the WebSocket connection, backend scoping,
  // or anything protocol-related, unlike deviceId above. Purely what's shown
  // to a human on screen instead of the raw technical identifier.
  deviceName: import.meta.env.VITE_SIM_DEVICE_NAME || "Agnivo's Smart Watch",
  simulatorUrl: import.meta.env.VITE_SIMULATOR_WS_URL || 'ws://localhost:8765',
  backendUrl: import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000',
  backendAuthToken: import.meta.env.VITE_BACKEND_AUTH_TOKEN || 'dev-demo-token',
}

const backendClient = createBackendClient({
  baseUrl: config.backendUrl,
  authToken: config.backendAuthToken,
})

const deviceConnection = createWearableDeviceConnection({ simulatorUrl: config.simulatorUrl })

function App() {
  const [paired, setPaired] = useState(false)
  const viewState = useLiveView(paired, {
    deviceId: config.deviceId,
    deviceConnection,
    backendClient,
  })

  if (!paired) {
    return <Onboarding deviceName={config.deviceName} onConnect={() => setPaired(true)} />
  }

  return <LiveScreen viewState={viewState} deviceName={config.deviceName} />
}

export default App
