/**
 * Small hand-authored line/fill icons — simple geometry (circles, ellipses,
 * a couple of short paths), not detailed illustration. Deliberately not
 * emoji: at this level of visual finish, emoji reads as a placeholder
 * rather than a considered choice.
 */

export function HeartIcon({ size = 16, className }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 20.2 4.6 13c-2.1-2.1-2.1-5.5 0-7.6 2-2 5.3-2 7.3.1l.1.1.1-.1c2-2.1 5.3-2.1 7.3-.1 2.1 2.1 2.1 5.5 0 7.6L12 20.2Z"
        fill="currentColor"
      />
    </svg>
  )
}

export function FootstepsIcon({ size = 18, className }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <ellipse cx="8" cy="7.5" rx="3" ry="4.2" fill="currentColor" transform="rotate(-12 8 7.5)" />
      <circle cx="5.4" cy="12.5" r="1.15" fill="currentColor" />
      <ellipse cx="16" cy="16.5" rx="3" ry="4.2" fill="currentColor" transform="rotate(12 16 16.5)" />
      <circle cx="18.6" cy="11.5" r="1.15" fill="currentColor" />
    </svg>
  )
}

export function BatteryIcon({ size = 18, className }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="2.5" y="7" width="17" height="10" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
      <rect x="20.5" y="10" width="2" height="4" rx="1" fill="currentColor" />
    </svg>
  )
}
