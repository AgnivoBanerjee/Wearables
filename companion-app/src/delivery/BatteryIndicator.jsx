import { BatteryIcon } from './icons'

export function BatteryIndicator({ percent }) {
  if (percent == null) {
    return <div className="stat-card stat-card-empty" aria-hidden="true" />
  }

  const low = percent <= 20

  return (
    <div className="stat-card">
      <BatteryIcon size={18} className={low ? 'stat-icon-low' : 'stat-icon-battery'} />
      <span className="stat-value">{percent}%</span>
      <span className="stat-label">battery</span>
      <span className="battery-bar">
        <span
          className="battery-fill"
          style={{ width: `${percent}%`, background: low ? 'var(--accent-battery-low)' : 'var(--accent-battery-ok)' }}
        />
      </span>
    </div>
  )
}
