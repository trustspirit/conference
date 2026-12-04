import { describe, it, expect } from 'vitest'
import { computeBudgetUsage } from './budgetUsage'

describe('computeBudgetUsage', () => {
  it('returns null without a total budget', () => {
    expect(
      computeBudgetUsage({ usedKrw: 1000, usedUsd: 0, usdToKrwRate: 0, totalBudget: 0 })
    ).toBeNull()
  })

  it('reports KRW usage against the default warning threshold', () => {
    expect(
      computeBudgetUsage({ usedKrw: 500_000, usedUsd: 0, usdToKrwRate: 0, totalBudget: 1_000_000 })
    ).toEqual({
      usedAmount: 500_000,
      percent: 50,
      warningThreshold: 85,
      exceeded: false,
      warning: false
    })
  })

  it('adds USD spending converted with the project rate', () => {
    const usage = computeBudgetUsage({
      usedKrw: 500_000,
      usedUsd: 400,
      usdToKrwRate: 1400,
      totalBudget: 1_000_000
    })
    expect(usage).toEqual({
      usedAmount: 1_060_000,
      percent: 106,
      warningThreshold: 85,
      exceeded: true,
      warning: true
    })
  })

  it('ignores USD when no rate is configured', () => {
    const usage = computeBudgetUsage({
      usedKrw: 500_000,
      usedUsd: 400,
      usdToKrwRate: 0,
      totalBudget: 1_000_000
    })
    expect(usage?.percent).toBe(50)
  })

  it('honours a project-specific warning threshold', () => {
    const usage = computeBudgetUsage({
      usedKrw: 700_000,
      usedUsd: 0,
      usdToKrwRate: 0,
      totalBudget: 1_000_000,
      warningThreshold: 70
    })
    expect(usage).toEqual({
      usedAmount: 700_000,
      percent: 70,
      warningThreshold: 70,
      exceeded: false,
      warning: true
    })
  })
})
