import { useEffect, useRef, useState } from 'react'

/**
 * Ported from an earlier web app's identical logic (since removed) —
 * presentation-only rolling history for the HR sparkline, not domain
 * state, which is why it stays out of companion-core. Plain React
 * hooks, no DOM — ports unchanged.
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
