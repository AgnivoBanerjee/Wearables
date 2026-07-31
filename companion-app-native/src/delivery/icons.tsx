/**
 * Same hand-authored icon geometry as companion-app/src/delivery/icons.jsx
 * (simple shapes, not detailed illustration, deliberately not emoji) —
 * ported to react-native-svg's element set (Svg/Path/Ellipse/Circle/Rect)
 * since RN has no inline <svg> support at all, unlike a browser.
 */
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg'

type IconProps = { size?: number; color?: string }

export function HeartIcon({ size = 16, color = '#fff' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 20.2 4.6 13c-2.1-2.1-2.1-5.5 0-7.6 2-2 5.3-2 7.3.1l.1.1.1-.1c2-2.1 5.3-2.1 7.3-.1 2.1 2.1 2.1 5.5 0 7.6L12 20.2Z"
        fill={color}
      />
    </Svg>
  )
}

export function FootstepsIcon({ size = 18, color = '#fff' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Ellipse cx={8} cy={7.5} rx={3} ry={4.2} fill={color} transform="rotate(-12 8 7.5)" />
      <Circle cx={5.4} cy={12.5} r={1.15} fill={color} />
      <Ellipse cx={16} cy={16.5} rx={3} ry={4.2} fill={color} transform="rotate(12 16 16.5)" />
      <Circle cx={18.6} cy={11.5} r={1.15} fill={color} />
    </Svg>
  )
}

export function BatteryIcon({ size = 18, color = '#fff' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={2.5} y={7} width={17} height={10} rx={2.5} stroke={color} strokeWidth={1.6} />
      <Rect x={20.5} y={10} width={2} height={4} rx={1} fill={color} />
    </Svg>
  )
}

export function WorkoutIcon({ size = 18, color = '#fff' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" fill={color} />
    </Svg>
  )
}

export function RestIcon({ size = 18, color = '#fff' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={6} y={4} width={4} height={16} rx={1.6} fill={color} />
      <Rect x={14} y={4} width={4} height={16} rx={1.6} fill={color} />
    </Svg>
  )
}

export function SleepIcon({ size = 18, color = '#fff' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11Z"
        fill={color}
      />
    </Svg>
  )
}
