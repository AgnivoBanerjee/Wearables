import { BatteryIndicator } from './BatteryIndicator'
import { ConnectionStatusBadge } from './ConnectionStatusBadge'
import { FootstepsIcon, HeartIcon } from './icons'
import { Sparkline } from './Sparkline'
import { useRecentValues } from './useRecentValues'

// Per docs/06_Wireframes.md §2 — dumb: reads only from LiveViewState, never
// touches the WebSocket directly. hrHistory is presentation-only rolling
// state (useRecentValues.js) for the sparkline — deliberately not part of
// LiveViewState (see that hook's doc comment for why).
export function LiveScreen({ viewState, deviceId }) {
  const { currentHr, todaySteps, batteryPercent, connectionStatus } = viewState
  const hrHistory = useRecentValues(currentHr)
  const beatSeconds = currentHr ? Math.max(0.4, 60 / currentHr) : 1.4

  return (
    <div className="live-screen">
      <div className="top-row">
        <ConnectionStatusBadge status={connectionStatus} />
        {deviceId ? <span className="device-label">{deviceId}</span> : null}
      </div>

      <div className="hero">
        <p className="eyebrow">
          <HeartIcon size={12} />
          Heart rate
        </p>

        <div className="pulse-wrap">
          <span className="pulse-ring" style={{ '--beat-duration': `${beatSeconds.toFixed(2)}s` }} aria-hidden="true" />
          <span className="hr-value-row">
            <span className="hr-value">{currentHr ?? '--'}</span>
            <span className="hr-unit">bpm</span>
          </span>
        </div>

        <p className="hr-caption">{connectionStatus === 'connected' ? 'Live, updating' : 'Waiting for data…'}</p>

        <div className="sparkline-wrap">
          <Sparkline values={hrHistory} stroke="var(--accent-hr)" />
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <FootstepsIcon size={18} className="stat-icon-steps" />
          <span className="stat-value">{todaySteps.toLocaleString()}</span>
          <span className="stat-label">steps today</span>
        </div>
        <BatteryIndicator percent={batteryPercent} />
      </div>
    </div>
  )
}
