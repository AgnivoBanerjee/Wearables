import { BatteryIcon } from './icons'

// Deliberately a small top-bar chip, not a stat-card: battery is a device
// status, not a health metric a user watches the way they watch HR/steps —
// it belongs alongside the connection status, not competing for the same
// visual weight as the data that's actually the point of the app.
export function BatteryIndicator({ percent }) {
  if (percent == null) return null

  const low = percent <= 20

  return (
    <span className="battery-chip" title={`Battery ${percent}%`}>
      <BatteryIcon size={13} className={low ? 'stat-icon-low' : 'stat-icon-battery'} />
      <span>{percent}%</span>
    </span>
  )
}
