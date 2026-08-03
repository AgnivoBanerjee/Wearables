/**
 * View-state reducer — domain layer: the business rules for how a reading
 * or a backend snapshot updates what's shown (e.g. step_count uses
 * `cumulative`, never `delta`). Pure: (state, action) => state, no DOM,
 * network, or React here — application/useLiveView.js is what orchestrates
 * this against the outside world.
 *
 * Reading shapes on the wire, keyed by `characteristic`
 * (see sdk/src/domain/models.js for the decoded shapes):
 *   heart_rate:    { value, unit, ... }
 *   step_count:    { cumulative, delta, ... }
 *   battery_level: { percent, unit, ... }
 */
export const initialLiveViewState = {
  currentHr: null,
  todaySteps: 0,
  batteryPercent: null,
  connectionStatus: 'idle', // idle | connecting | connected | reconnecting | disconnected
  lastUpdated: null,
}

export function liveViewReducer(state, action) {
  switch (action.type) {
    case 'status-changed':
      return { ...state, connectionStatus: action.status }
    case 'reading-received':
      return applyReading(state, action.reading)
    case 'hydrated':
      return applySnapshot(state, action.snapshot)
    default:
      return state
  }
}

function applyReading(state, reading) {
  const lastUpdated = reading.ts
  switch (reading.characteristic) {
    case 'heart_rate':
      return { ...state, currentHr: reading.value, lastUpdated }
    case 'step_count':
      return { ...state, todaySteps: reading.cumulative, lastUpdated }
    case 'battery_level':
      return { ...state, batteryPercent: reading.percent, lastUpdated }
    default:
      return state
  }
}

// Backend snapshot shape (backend/delivery/schemas.py ReadingOut), keyed by
// characteristic — unlike the firmware's wire shape, the backend always
// uses a single generic `value` field regardless of characteristic.
function applySnapshot(state, snapshot) {
  let next = state
  if (snapshot.heart_rate) {
    next = { ...next, currentHr: snapshot.heart_rate.value, lastUpdated: snapshot.heart_rate.ts }
  }
  if (snapshot.step_count) {
    next = { ...next, todaySteps: snapshot.step_count.value, lastUpdated: snapshot.step_count.ts }
  }
  if (snapshot.battery_level) {
    next = { ...next, batteryPercent: snapshot.battery_level.value, lastUpdated: snapshot.battery_level.ts }
  }
  return next
}
