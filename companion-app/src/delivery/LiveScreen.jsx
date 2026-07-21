import { BatteryIndicator } from './BatteryIndicator'
import { ConnectionStatusBadge } from './ConnectionStatusBadge'

// Per docs/06_Wireframes.md §2 — dumb: reads only from LiveViewState, never
// touches the WebSocket directly.
export function LiveScreen({ viewState }) {
  const { currentHr, todaySteps, batteryPercent, connectionStatus } = viewState

  return (
    <div className="live-screen">
      <div className="top-row">
        <ConnectionStatusBadge status={connectionStatus} />
        <BatteryIndicator percent={batteryPercent} />
      </div>

      <div className="hr">
        <span className="hr-value">{currentHr ?? '--'}</span>
        <span className="hr-unit">bpm</span>
      </div>
      <p className="hr-caption">
        {connectionStatus === 'connected' ? 'live, updating' : 'waiting for data…'}
      </p>

      <p className="steps">👣 {todaySteps.toLocaleString()} steps today</p>
    </div>
  )
}
