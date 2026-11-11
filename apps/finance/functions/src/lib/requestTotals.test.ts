import { describe, it, expect } from 'vitest'
import { computeRequestTotals, totalsCorrection } from './requestTotals'

describe('computeRequestTotals', () => {
  it('sums KRW and USD separately, treating a missing currency as KRW', () => {
    expect(
      computeRequestTotals([
        { amount: 1000 },
        { amount: 2500, currency: 'KRW' },
        { amount: 10.5, currency: 'USD' }
      ])
    ).toEqual({ totalAmount: 3500, totalAmountUsd: 10.5 })
  })

  it('omits totalAmountUsd when there is no USD', () => {
    expect(computeRequestTotals([{ amount: 1000 }])).toEqual({ totalAmount: 1000 })
  })

  it('ignores non-numeric amounts and a missing item list', () => {
    expect(computeRequestTotals([{ amount: '5000' }, { amount: NaN }, { amount: 7 }])).toEqual({
      totalAmount: 7
    })
    expect(computeRequestTotals(undefined)).toEqual({ totalAmount: 0 })
  })
})

describe('totalsCorrection', () => {
  it('returns null when the stored totals match the items', () => {
    expect(totalsCorrection({ items: [{ amount: 1000 }], totalAmount: 1000 })).toBeNull()
    expect(
      totalsCorrection({ items: [{ amount: 1000 }], totalAmount: 1000, totalAmountUsd: null })
    ).toBeNull()
    expect(
      totalsCorrection({
        items: [
          { amount: 0.1, currency: 'USD' },
          { amount: 0.2, currency: 'USD' }
        ],
        totalAmount: 0,
        totalAmountUsd: 0.1 + 0.2
      })
    ).toBeNull()
  })

  it('returns the real totals when the KRW total is understated', () => {
    expect(totalsCorrection({ items: [{ amount: 5_000_000 }], totalAmount: 100 })).toEqual({
      totalAmount: 5_000_000
    })
  })

  it('returns the real totals when a USD amount is hidden or invented', () => {
    expect(totalsCorrection({ items: [{ amount: 900, currency: 'USD' }], totalAmount: 0 })).toEqual(
      { totalAmount: 0, totalAmountUsd: 900 }
    )
    expect(
      totalsCorrection({ items: [{ amount: 1000 }], totalAmount: 1000, totalAmountUsd: 50 })
    ).toEqual({ totalAmount: 1000 })
  })
})
