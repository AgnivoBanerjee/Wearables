import { useEffect, useState } from 'react'
import watchPhoto from '../assets/2de82443ad2191540485a070dd279896.jpg'

// Pairing stub per docs/06_Wireframes.md §1 — deliberately thin, since real
// BLE pairing is out of scope for the POC (docs/04 §7). deviceName is a
// display-only label passed in by the composition root (App.jsx) — never
// the technical deviceId the actual connection uses, so this stays a pure
// presentational component either way. The 800ms fake-search delay and
// prop contract are otherwise unchanged from the original stub — only the
// visual treatment changed, confined entirely to this file and index.css.
export function Onboarding({ deviceName, onConnect }) {
  const [found, setFound] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setFound(true), 800)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div className="onboarding" style={{ '--onboarding-photo': `url(${watchPhoto})` }}>
      <div className="onboarding-copy">
        <p className="onboarding-status">Device not paired</p>
        <h1>Connect your device for continuous health monitoring.</h1>
      </div>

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
          <p className="device-id">{deviceName}</p>
          <button type="button" onClick={onConnect}>
            Connect
          </button>
        </div>
      )}
    </div>
  )
}
