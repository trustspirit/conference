import { describe, it, expect } from 'vitest'
import { requestIdsHeldElsewhere, chunk } from './settlementRevert'

const BATCH = ['s1', 's2']

describe('requestIdsHeldElsewhere', () => {
  it('ignores the docs being reverted and collects ids from the rest', () => {
    const held = requestIdsHeldElsewhere(
      [
        { id: 's1', requestIds: ['r1', 'r2'] },
        { id: 'krw-doc', requestIds: ['r1'] },
        { id: 'legacy' }
      ],
      BATCH
    )
    expect([...held]).toEqual([['r1', 'krw-doc']])
  })
})

describe('chunk', () => {
  it('splits into slices of at most the given size', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
    expect(chunk([], 30)).toEqual([])
  })
})
