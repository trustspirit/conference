import { describe, it, expect } from 'vitest'
import { aggregateProjectStats } from './projectSummary'

const request = (status: string, amount: number, extra: Record<string, unknown> = {}) => ({
  status,
  totalAmount: amount,
  committee: 'operations',
  date: '2026-03-05',
  items: [{ budgetCode: 5100, amount }],
  ...extra
})

describe('aggregateProjectStats', () => {
  it('counts every request but leaves rejected and cancelled ones out of the amounts', () => {
    const stats = aggregateProjectStats(
      [
        request('pending', 1000),
        request('reviewed', 2000),
        request('approved', 3000),
        request('settled', 4000),
        request('rejected', 50_000),
        request('force_rejected', 60_000),
        request('cancelled', 70_000)
      ],
      0
    )

    expect(stats.total).toBe(7)
    expect(stats.rejected).toBe(2)
    expect(stats.totalAmount).toBe(10_000)
    expect(stats.approvedAmount).toBe(7000)
    expect(stats.byCommittee.operations).toEqual({ count: 4, amount: 10_000, approvedAmount: 7000 })
    expect(stats.byBudgetCode[5100]).toEqual({ count: 4, amount: 10_000, approvedAmount: 7000 })
    expect(stats.monthlyTrend['2026-03']).toBe(10_000)
    expect(stats.monthlyCount['2026-03']).toBe(4)
    expect(stats.dailyTrend['2026-03-05']).toBe(10_000)
  })

  it('does not double count a rejected original next to its resubmission', () => {
    const stats = aggregateProjectStats([request('rejected', 5000), request('pending', 5000)], 0)
    expect(stats.totalAmount).toBe(5000)
    expect(stats.byBudgetCode[5100].amount).toBe(5000)
  })

  it('converts USD only when a rate is set', () => {
    const usd = request('approved', 0, {
      totalAmountUsd: 10,
      items: [{ budgetCode: 5200, amount: 10, currency: 'USD' }]
    })
    expect(aggregateProjectStats([usd], 0).totalAmount).toBe(0)
    const converted = aggregateProjectStats([usd], 1400)
    expect(converted.totalAmount).toBe(14_000)
    expect(converted.byBudgetCode[5200].approvedAmount).toBe(14_000)
  })
})
