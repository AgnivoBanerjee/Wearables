import { useId } from 'react'

/**
 * A minimal SVG polyline for a rolling series of numbers. No charting
 * library — this repo deliberately keeps dependencies lean (see the SDK's
 * "no chart lib" precedent in docs/14 §9), and a few dozen points don't
 * need one. A soft gradient area fill under the line and a highlighted dot
 * on the latest point are the two cheap additions that make a sparkline
 * read as considered rather than a bare debug plot.
 */
export function Sparkline({ values, width = 220, height = 44, stroke = 'currentColor' }) {
  const gradientId = useId()

  if (!values || values.length < 2) {
    return <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" />
  }

  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min || 1
  const stepX = width / (values.length - 1)
  const coords = values.map((v, i) => {
    const x = i * stepX
    const y = height - ((v - min) / range) * (height - 6) - 3
    return [x, y]
  })
  const points = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const [lastX, lastY] = coords[coords.length - 1]
  const areaPoints = `0,${height} ${points} ${width},${height}`

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.32" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill={`url(#${gradientId})`} stroke="none" />
      <polyline points={points} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lastX} cy={lastY} r="3.5" fill={stroke} />
    </svg>
  )
}
