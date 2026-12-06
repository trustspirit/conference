import { describe, it, expect } from 'vitest'
import { budgetBucket, computeBudgetUsage } from './budgetUsage'

const none = { krw: 0, usd: 0 }

describe('budgetBucket', () => {
  it('counts approved and settled as spent, pending and reviewed as in progress', () => {
    expect(budgetBucket('approved')).toBe('spent')
    expect(budgetBucket('settled')).toBe('spent')
    expect(budgetBucket('pending')).toBe('inProgress')
    expect(budgetBucket('reviewed')).toBe('inProgress')
    expect(budgetBucket('rejected')).toBeNull()
    expect(budgetBucket('force_rejected')).toBeNull()
    expect(budgetBucket('cancelled')).toBeNull()
  })
})

describe('computeBudgetUsage', () => {
  it('returns null without a total budget', () => {
    expect(
      computeBudgetUsage({
        spent: { krw: 1000, usd: 0 },
        inProgress: none,
        usdToKrwRate: 0,
        totalBudget: 0
      })
    ).toBeNull()
  })

  it('shows spent alone but warns on spent + in progress', () => {
    expect(
      computeBudgetUsage({
        spent: { krw: 500_000, usd: 0 },
        inProgress: { krw: 400_000, usd: 0 },
        usdToKrwRate: 0,
        totalBudget: 1_000_000
      })
    ).toEqual({
      spentAmount: 500_000,
      inProgressAmount: 400_000,
      percent: 50,
      committedPercent: 90,
      warningThreshold: 85,
      exceeded: false,
      warning: true,
      excludedUsd: 0
    })
  })

  it('converts USD with the project rate and ignores it without one', () => {
    const args = { spent: { krw: 500_000, usd: 400 }, inProgress: none, totalBudget: 1_000_000 }
    expect(computeBudgetUsage({ ...args, usdToKrwRate: 1400 })?.spentAmount).toBe(1_060_000)
    expect(computeBudgetUsage({ ...args, usdToKrwRate: 0 })?.spentAmount).toBe(500_000)
  })

  it('reports spent + in-progress USD as excluded only without a rate', () => {
    const args = {
      spent: { krw: 0, usd: 400 },
      inProgress: { krw: 0, usd: 100.5 },
      totalBudget: 1_000_000
    }
    expect(computeBudgetUsage({ ...args, usdToKrwRate: 0 })?.excludedUsd).toBe(500.5)
    expect(computeBudgetUsage({ ...args, usdToKrwRate: 1400 })?.excludedUsd).toBe(0)
  })

  it('judges warning and exceeded on amounts, not the rounded percent', () => {
    const at = (krw: number) =>
      computeBudgetUsage({
        spent: { krw, usd: 0 },
        inProgress: none,
        usdToKrwRate: 0,
        totalBudget: 1_000_000
      })
    expect(at(995_000)).toMatchObject({ committedPercent: 100, exceeded: false })
    expect(at(845_000)).toMatchObject({ committedPercent: 85, warning: false })
  })

  it('honours a project-specific warning threshold', () => {
    const usage = computeBudgetUsage({
      spent: { krw: 700_000, usd: 0 },
      inProgress: none,
      usdToKrwRate: 0,
      totalBudget: 1_000_000,
      warningThreshold: 70
    })
    expect(usage?.warning).toBe(true)
  })
})
