/**
 * Same math as companion-app/src/delivery/Sparkline.jsx (a soft gradient
 * area fill under the line, a highlighted endpoint dot, no charting
 * library — this repo's established "no chart lib" precedent applies
 * equally here) — ported to react-native-svg's element set, since RN has
 * no inline <svg>.
 */
import { useId } from 'react'
import Svg, { Circle, Defs, LinearGradient, Polygon, Polyline, Stop } from 'react-native-svg'

type SparklineProps = {
  values: number[]
  width?: number
  height?: number
  stroke?: string
}

export function Sparkline({ values, width = 220, height = 44, stroke = '#fff' }: SparklineProps) {
  const gradientId = useId()

  if (!values || values.length < 2) {
    return <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} />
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
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={stroke} stopOpacity={0.32} />
          <Stop offset="100%" stopColor={stroke} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Polygon points={areaPoints} fill={`url(#${gradientId})`} stroke="none" />
      <Polyline
        points={points}
        fill="none"
        stroke={stroke}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx={lastX} cy={lastY} r={3.5} fill={stroke} />
    </Svg>
  )
}
