import { useEffect, useState } from 'react'

const DEVICE_ID = import.meta.env.VITE_SIM_DEVICE_ID || 'sim-device-001'

// Pairing stub per docs/06_Wireframes.md §1 — deliberately thin, since real
// BLE pairing is out of scope for the POC (docs/04 §7).
export function Onboarding({ onConnect }) {
  const [found, setFound] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setFound(true), 800)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div className="onboarding">
      <h1>Pair your device</h1>
      {!found ? (
        <p className="searching">◎ Searching…</p>
      ) : (
        <>
          <p>Found: "{DEVICE_ID}"</p>
          <button type="button" onClick={onConnect}>
            Connect
          </button>
        </>
      )}
    </div>
  )
}
