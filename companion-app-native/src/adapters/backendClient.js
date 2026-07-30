/**
 * Adapter implementing the BackendClient port (@wearables-poc/companion-core's
 * application/ports.js) — identical logic to companion-app's own
 * backendClient.js (both just call fetch(); nothing here is web-specific).
 * Kept as its own file rather than moved into companion-core: adapters are
 * deliberately per-app in this project's convention (each of firmware-
 * simulator/SDK/firmware-esp32 owns its own wire-format adapter too), even
 * when the code happens to be identical — companion-core was scoped to
 * domain/application only (docs/04 §2's note on the extraction).
 *
 * Real-device networking caveat, not solved here: `baseUrl` pointing at
 * localhost only reaches the backend from a simulator/emulator on the same
 * machine. A physical phone needs the dev machine's real LAN IP (or a
 * tunnel) — a config value the composition root (App.tsx) supplies, not
 * something this adapter should guess at.
 */
const CHARACTERISTICS = ['heart_rate', 'step_count', 'battery_level']

function toBackendValue(reading) {
  switch (reading.characteristic) {
    case 'heart_rate':
      return reading.value
    case 'step_count':
      return reading.cumulative
    case 'battery_level':
      return reading.percent
    default:
      return null
  }
}

export function createBackendClient({ baseUrl, authToken }) {
  function authHeaders() {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    }
  }

  async function postReadings(deviceId, readings) {
    const body = {
      device_id: deviceId,
      readings: readings
        .map((reading) => ({
          characteristic: reading.characteristic,
          value: toBackendValue(reading),
          ts: reading.ts,
        }))
        .filter((reading) => reading.value != null),
    }
    if (body.readings.length === 0) return

    await fetch(`${baseUrl}/ingest`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(body),
    })
  }

  async function getLatestReadings(deviceId) {
    const results = await Promise.all(
      CHARACTERISTICS.map(async (characteristic) => {
        const url = `${baseUrl}/readings?device_id=${encodeURIComponent(deviceId)}&characteristic=${characteristic}&limit=1`
        const response = await fetch(url, { headers: authHeaders() })
        if (!response.ok) return [characteristic, null]
        const rows = await response.json()
        return [characteristic, rows[0] ?? null]
      }),
    )
    return Object.fromEntries(results)
  }

  return { postReadings, getLatestReadings }
}
