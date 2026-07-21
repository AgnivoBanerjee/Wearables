export function BatteryIndicator({ percent }) {
  if (percent == null) return null
  return <span className="battery">🔋 {percent}%</span>
}
