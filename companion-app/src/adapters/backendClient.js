/**
 * Adapter implementing the BackendClient port: forwards readings to the
 * backend's ingestion API and fetches the latest known snapshot on load.
 * The backend's `Reading` shape is flatter than the firmware's (a single
 * numeric `value`, docs/09 §7) — this adapter is what translates between
 * the two, mirroring how websocketDeviceConnection translates the wire
 * shape into reading-received actions.
 */
const BASE_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000'
const AUTH_TOKEN = import.meta.env.VITE_BACKEND_AUTH_TOKEN || 'dev-demo-token'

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

function authHeaders() {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${AUTH_TOKEN}`,
  }
}

export async function postReadings(deviceId, readings) {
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

  await fetch(`${BASE_URL}/ingest`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
  })
}

export async function getLatestReadings(deviceId) {
  const results = await Promise.all(
    CHARACTERISTICS.map(async (characteristic) => {
      const url = `${BASE_URL}/readings?device_id=${encodeURIComponent(deviceId)}&characteristic=${characteristic}&limit=1`
      const response = await fetch(url, { headers: authHeaders() })
      if (!response.ok) return [characteristic, null]
      const rows = await response.json()
      return [characteristic, rows[0] ?? null]
    }),
  )
  return Object.fromEntries(results)
}
