import { useEffect, useRef, useState } from 'react'

/**
 * Presentation-only rolling history for the HR sparkline — NOT domain
 * state. Unlike domain/readingBatcher.js (dropping data there is a real
 * business decision about acceptable loss during a sync gap), how many
 * points a decorative sparkline keeps has zero product consequence, so it
 * stays local to the UI rather than in the tested reducer.
 */
export function useRecentValues(value, maxPoints = 40) {
  const [values, setValues] = useState([])
  const lastValue = useRef(null)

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
