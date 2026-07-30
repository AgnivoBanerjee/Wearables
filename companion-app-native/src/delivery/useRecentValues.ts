import { useEffect, useRef, useState } from 'react'

/**
 * Identical logic to companion-app/src/delivery/useRecentValues.js —
 * presentation-only rolling history for the HR sparkline, not domain
 * state (see that file's doc comment for why it stays out of
 * companion-core). Plain React hooks, no DOM — ports unchanged.
 */
export function useRecentValues(value: number | null, maxPoints = 40): number[] {
  const [values, setValues] = useState<number[]>([])
  const lastValue = useRef<number | null>(null)

  useEffect(() => {
    if (value == null || value === lastValue.current) return
    lastValue.current = value
    setValues((prev) => {
      const next = [...prev, value]
      return next.length > maxPoints ? next.slice(next.length - maxPoints) : next
    })
  }, [value, maxPoints])

  return values
}
