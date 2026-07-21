import { describe, expect, it } from 'vitest'
import { createReadingBatcher } from './readingBatcher'

describe('readingBatcher', () => {
  it('accumulates pushed readings until flushed', () => {
    const batcher = createReadingBatcher()
    batcher.push({ characteristic: 'heart_rate', value: 70 })
    batcher.push({ characteristic: 'heart_rate', value: 72 })

    expect(batcher.flush()).toEqual([
      { characteristic: 'heart_rate', value: 70 },
      { characteristic: 'heart_rate', value: 72 },
    ])
  })

  it('clears the batch after flushing', () => {
    const batcher = createReadingBatcher()
    batcher.push({ characteristic: 'heart_rate', value: 70 })
    batcher.flush()

    expect(batcher.flush()).toEqual([])
  })

  it('starts empty', () => {
    const batcher = createReadingBatcher()
    expect(batcher.flush()).toEqual([])
  })
})
