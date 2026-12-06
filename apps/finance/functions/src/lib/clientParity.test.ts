import { describe, it, expect } from 'vitest'
import { PROJECT_ROLES, canFinalApproveRequest } from '../shared/roles'
import { budgetBucket, toBudgetKrw, type BudgetBucket } from '../shared/requestStatus'
import { approvalMailRoles } from './notificationRecipients'
import { aggregateProjectStats } from './projectSummary'

// Server code that re-implements a shared rule its own way, pinned to that rule.
describe('client parity', () => {
  it('summary spent and in-progress amounts follow the shared buckets', () => {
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
    const sum = (bucket: BudgetBucket) =>
      requests
        .filter((r) => budgetBucket(r.status) === bucket)
        .reduce((s, r) => s + toBudgetKrw(r.totalAmount, r.totalAmountUsd, 1300), 0)

    expect(stats.approvedAmount).toBe(sum('spent'))
    expect(stats.pendingAmount + stats.reviewedAmount).toBe(sum('inProgress'))
    expect(stats.totalAmount).toBe(sum('spent') + sum('inProgress'))
  })

  it('approval mail goes to exactly the roles that can final-approve', () => {
    const project = { directorApprovalThreshold: 100_000, usdToKrwRate: 1000 }
    const amounts = [
      [50_000, 0],
      [150_000, 0],
      [0, 50],
      [0, 150]
    ] as const
    for (const c of ['operations', 'preparation'] as const)
      for (const [krw, usd] of amounts) {
        const expected = PROJECT_ROLES.filter(
          (r) => r !== 'admin' && canFinalApproveRequest(r, c, krw, 100_000, usd, 1000)
        )
        expect(approvalMailRoles(c, false, krw, usd, project).sort()).toEqual(expected.sort())
      }
  })
})
