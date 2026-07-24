import { useEffect, useState } from 'react'

// Pairing stub per docs/06_Wireframes.md §1 — deliberately thin, since real
// BLE pairing is out of scope for the POC (docs/04 §7). deviceId is passed
// in by the composition root (App.jsx) rather than read from env here, so
// this stays a pure presentational component. The 800ms fake-search delay
// and prop contract are unchanged from the original stub — only the visual
// treatment changed.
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
        <>
          <div className="radar" aria-hidden="true">
            <span className="radar-ring" />
            <span className="radar-ring" />
            <span className="radar-ring" />
            <span className="radar-core" />
          </div>
          <p className="searching-label">Searching…</p>
        </>
      ) : (
        <div className="device-found">
          <p className="found-label">Device found</p>
          <p className="device-id">{deviceId}</p>
          <button type="button" onClick={onConnect}>
            Connect
          </button>
        </div>
      )}
    </div>
  )
}
