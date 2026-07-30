/**
 * Domain: a small, framework-free accumulator — push() collects readings,
 * flush() returns and clears them. Accumulate-and-drop-when-flushed is a
 * business rule about batching, not an I/O concern, so this lives in
 * domain rather than adapters/ (same reasoning as firmware-simulator's
 * ReadingBuffer — docs/09 §6). Whatever schedules the flush (a setInterval
 * in application/useLiveView.js) is not this module's concern.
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
