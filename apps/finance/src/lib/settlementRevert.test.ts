import { describe, it, expect } from 'vitest'
import { revertRequestAction, requestIdsHeldElsewhere, chunk } from './settlementRevert'

const BATCH = ['s1', 's2']

describe('revertRequestAction', () => {
  it("reverts a 'settled' request whose settlementId belongs to this batch", () => {
    expect(revertRequestAction('settled', 's1', BATCH)).toBe('revert')
  })
  it('skips a request whose settlementId belongs to a different batch (re-settled elsewhere)', () => {
    expect(revertRequestAction('settled', 's9', BATCH)).toBe('skip')
  })
  it("skips an already-'approved' request", () => {
    expect(revertRequestAction('approved', 's1', BATCH)).toBe('skip')
  })
  it('skips when settlementId is missing', () => {
    expect(revertRequestAction('settled', null, BATCH)).toBe('skip')
    expect(revertRequestAction('settled', undefined, BATCH)).toBe('skip')
  })
})

describe('revertRequestAction with sibling settlements', () => {
  it('skips a request another settlement doc outside the batch still references', () => {
    expect(revertRequestAction('settled', 's1', BATCH, true)).toBe('skip')
  })
  it('reverts when no other settlement references the request', () => {
    expect(revertRequestAction('settled', 's1', BATCH, false)).toBe('revert')
  })
})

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
