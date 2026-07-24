/**
 * A minimal SVG polyline for a rolling series of numbers. No charting
 * library — this repo deliberately keeps dependencies lean (see the SDK's
 * "no chart lib" precedent in docs/14 §9), and a few dozen points don't
 * need one.
 */
export function Sparkline({ values, width = 220, height = 44, stroke = 'currentColor' }) {
  if (!values || values.length < 2) {
    return <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" />
  }

  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min || 1
  const stepX = width / (values.length - 1)
  const points = values
    .map((v, i) => {
      const x = i * stepX
      const y = height - ((v - min) / range) * (height - 6) - 3
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline points={points} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
