import { describe, it, expect } from 'vitest'
import { sortWithinRuns } from './sortWithinRuns'

describe('sortWithinRuns', () => {
  it('keeps run order and sorts only inside each run', () => {
    const items = [
      { k: 'b', t: 1 },
      { k: 'b', t: 3 },
      { k: 'a', t: 2 },
      { k: 'a', t: 5 },
      { k: 'a', t: 4 },
      { k: 'c', t: 0 }
    ]
    const sorted = sortWithinRuns(
      items,
      (i) => i.k,
      (a, b) => b.t - a.t
    )
    expect(sorted.map((i) => `${i.k}${i.t}`)).toEqual(['b3', 'b1', 'a5', 'a4', 'a2', 'c0'])
  })

  it('returns an empty list unchanged', () => {
    expect(sortWithinRuns([], String, () => 0)).toEqual([])
  })
})
