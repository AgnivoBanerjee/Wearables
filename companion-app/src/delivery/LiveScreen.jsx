import { BatteryIndicator } from './BatteryIndicator'
import { ConnectionStatusBadge } from './ConnectionStatusBadge'
import { FootstepsIcon, HeartIcon } from './icons'
import { Sparkline } from './Sparkline'
import { useRecentValues } from './useRecentValues'

// Per docs/06_Wireframes.md §2 — dumb: reads only from LiveViewState, never
// touches the WebSocket directly. hrHistory is presentation-only rolling
// state (useRecentValues.js) for the sparkline — deliberately not part of
// LiveViewState (see that hook's doc comment for why).
export function LiveScreen({ viewState, deviceName }) {
  const { currentHr, todaySteps, batteryPercent, connectionStatus } = viewState
  const hrHistory = useRecentValues(currentHr)
  // 60/bpm alone (one real beat interval) still reads as busy at rest/sleep
  // rates once you account for how an expanding-ring animation is actually
  // perceived: two rings staggered half a cycle apart doubles the effective
  // "something is moving" frequency, and ease-out timing makes the ring's
  // fast initial expansion the dominant visual regardless of the nominal
  // duration. Stretching by 1.6x and dropping to a single ring (below) is a
  // deliberate departure from literal bpm-accuracy in favor of actually
  // reading as calm at low heart rates, while staying visibly faster during
  // a workout — communicating the state clearly matters more here than
  // strict physiological timing.
  const beatSeconds = currentHr ? Math.max(0.5, (60 / currentHr) * 1.6) : 1.4

  return (
    <div className="live-screen">
      <div className="top-row">
        <ConnectionStatusBadge status={connectionStatus} />
        <div className="top-row-right">
          {deviceName ? <span className="device-label">{deviceName}</span> : null}
          <BatteryIndicator percent={batteryPercent} />
        </div>
      </div>

      <div className="hero">
        <p className="eyebrow">
          <HeartIcon size={12} />
          Heart rate
        </p>

        <div className="pulse-wrap" style={{ '--beat-duration': `${beatSeconds.toFixed(2)}s` }}>
          <span className="pulse-ring" aria-hidden="true" />
          <span className="beat-ring" aria-hidden="true" />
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

      <div className="stat-card stat-card-steps">
        <span className="stat-icon-chip stat-icon-chip-steps">
          <FootstepsIcon size={18} className="stat-icon-steps" />
        </span>
        <span className="stat-value">{todaySteps.toLocaleString()}</span>
        <span className="stat-label">steps today</span>
      </div>
    </div>
  )
}
