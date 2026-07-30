/**
 * Adapter implementing the BackendClient port (@wearables-poc/companion-core's
 * application/ports.js):
 * forwards readings to the backend's ingestion API and fetches the latest
 * known snapshot on load. The backend's `Reading` shape is flatter than
 * the firmware's (a single numeric `value`, docs/09 §7) — this adapter is
 * what translates between the two, mirroring how websocketDeviceConnection
 * translates the wire shape into reading-received actions.
 *
 * Config (baseUrl, authToken) is injected by the composition root
 * (delivery/App.jsx) rather than read from import.meta.env here, so this
 * module stays a pure adapter with no knowledge of how it's configured.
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

/** @returns {import('@wearables-poc/companion-core/src/application/ports').BackendClient} */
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
