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
})
