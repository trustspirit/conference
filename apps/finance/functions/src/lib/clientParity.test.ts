import { describe, it, expect } from 'vitest'
import * as client from '../../../src/lib/budgetUsage'
import { aggregateProjectStats, IN_PROGRESS_STATUSES, SPENT_STATUSES } from './projectSummary'

// The client can't be imported at runtime by the functions build, so these pin the copies together.
describe('client parity', () => {
  it('budget statuses match the client definition', () => {
    expect(SPENT_STATUSES).toEqual([...client.SPENT_STATUSES])
    expect(IN_PROGRESS_STATUSES).toEqual([...client.IN_PROGRESS_STATUSES])
  })

  it('summary spent and in-progress amounts follow the client buckets', () => {
    const statuses = [
      'pending',
      'reviewed',
      'approved',
      'settled',
      'rejected',
      'force_rejected',
      'cancelled'
    ] as const
    const requests = statuses.map((status, i) => ({
      status,
      totalAmount: 1000 * (i + 1),
      totalAmountUsd: 10,
      committee: 'operations',
      items: [{ budgetCode: 5862, amount: 1000 * (i + 1) }],
      date: '2026-05-01'
    }))
    const stats = aggregateProjectStats(requests, 1300)
    const sum = (bucket: client.BudgetBucket) =>
      requests
        .filter((r) => client.budgetBucket(r.status) === bucket)
        .reduce((s, r) => s + client.toBudgetKrw(r.totalAmount, r.totalAmountUsd, 1300), 0)

    expect(stats.approvedAmount).toBe(sum('spent'))
    expect(stats.pendingAmount + stats.reviewedAmount).toBe(sum('inProgress'))
    expect(stats.totalAmount).toBe(sum('spent') + sum('inProgress'))
  })
})
