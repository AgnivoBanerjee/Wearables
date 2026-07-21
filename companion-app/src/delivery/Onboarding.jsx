import { useEffect, useState } from 'react'

// Pairing stub per docs/06_Wireframes.md §1 — deliberately thin, since real
// BLE pairing is out of scope for the POC (docs/04 §7). deviceId is passed
// in by the composition root (App.jsx) rather than read from env here, so
// this stays a pure presentational component.
export function Onboarding({ deviceId, onConnect }) {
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
          <p>Found: "{deviceId}"</p>
          <button type="button" onClick={onConnect}>
            Connect
          </button>
        </>
      )}
    </div>
  )
}
