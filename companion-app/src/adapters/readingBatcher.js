/**
 * Small, framework-free accumulator: push() collects readings, flush()
 * returns and clears them. Kept separate from backendClient so the
 * accumulate-and-clear logic is unit-testable without a real timer —
 * whatever schedules the flush (a setInterval in useLiveView) is not
 * this module's concern.
 */
export function createReadingBatcher() {
  let pending = []

  return {
    push(reading) {
      pending.push(reading)
    },
    flush() {
      const batch = pending
      pending = []
      return batch
    },
  }
}
