import { describe, expect, it } from 'vitest'
import { initialLiveViewState, liveViewReducer } from './liveViewState'

describe('liveViewReducer', () => {
  it('updates connection status', () => {
    const next = liveViewReducer(initialLiveViewState, {
      type: 'status-changed',
      status: 'connected',
    })
    expect(next.connectionStatus).toBe('connected')
  })

  it('applies a heart_rate reading', () => {
    const next = liveViewReducer(initialLiveViewState, {
      type: 'reading-received',
      reading: { characteristic: 'heart_rate', value: 74, unit: 'bpm', ts: '2026-01-01T00:00:00Z' },
    })
    expect(next.currentHr).toBe(74)
    expect(next.lastUpdated).toBe('2026-01-01T00:00:00Z')
  })

  it('applies a step_count reading using cumulative, not delta', () => {
    const next = liveViewReducer(initialLiveViewState, {
      type: 'reading-received',
      reading: { characteristic: 'step_count', cumulative: 3214, delta: 2, ts: '2026-01-01T00:00:00Z' },
    })
    expect(next.todaySteps).toBe(3214)
  })

  it('applies a battery_level reading', () => {
    const next = liveViewReducer(initialLiveViewState, {
      type: 'reading-received',
      reading: { characteristic: 'battery_level', percent: 82, unit: 'percent', ts: '2026-01-01T00:00:00Z' },
    })
    expect(next.batteryPercent).toBe(82)
  })

  it('ignores unknown characteristics', () => {
    const next = liveViewReducer(initialLiveViewState, {
      type: 'reading-received',
      reading: { characteristic: 'device_status', value: 'STREAMING', ts: '2026-01-01T00:00:00Z' },
    })
    expect(next).toEqual(initialLiveViewState)
  })

  it('hydrates from a backend snapshot on load', () => {
    const next = liveViewReducer(initialLiveViewState, {
      type: 'hydrated',
      snapshot: {
        heart_rate: { value: 71, ts: '2026-01-01T00:00:00Z' },
        step_count: { value: 3214, ts: '2026-01-01T00:00:00Z' },
        battery_level: { value: 82, ts: '2026-01-01T00:00:00Z' },
      },
    })
    expect(next.currentHr).toBe(71)
    expect(next.todaySteps).toBe(3214)
    expect(next.batteryPercent).toBe(82)
  })

  it('hydrates partially when some characteristics have no backend history yet', () => {
    const next = liveViewReducer(initialLiveViewState, {
      type: 'hydrated',
      snapshot: { heart_rate: null, step_count: null, battery_level: null },
    })
    expect(next).toEqual(initialLiveViewState)
  })
})
