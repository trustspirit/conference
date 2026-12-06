import { readFileSync } from 'fs'
import path from 'path'
import { describe, it, expect } from 'vitest'
import * as client from '../../../src/lib/budgetUsage'
import { MAX_UPLOAD_BYTES, ALLOWED_UPLOAD_TYPES } from '../../../src/lib/uploadLimits'
import { PROJECT_DELETION_GRACE_DAYS } from '../../../src/lib/projectDeletion'
import {
  ALL_ROLES,
  DEFAULT_APPROVAL_THRESHOLD,
  RESUBMITTABLE_STATUSES,
  canFinalApproveRequest,
  canSeeCommitteeRequests
} from '../../../src/lib/roles'
import { ACTION_PERMISSIONS } from '../../../src/lib/permissions'
import { canSplitRequest } from './splitCorporateCard'
import { DASHBOARD_ROLES } from './projectRole'
import { approvalMailRoles } from './notificationRecipients'
import { aggregateProjectStats, IN_PROGRESS_STATUSES, SPENT_STATUSES } from './projectSummary'

// Evaluates a module-private `const NAME = <expr>` from a functions source file.
function serverConst(file: string, name: string): unknown {
  const src = readFileSync(path.join(__dirname, '..', file), 'utf8')
  const match = src.match(new RegExp(`^const ${name} = (.+)$`, 'm'))
  if (!match) throw new Error(`${name} not found in ${file}`)
  return new Function(`return ${match[1]}`)()
}

// The functions build can't import client code, so these pin the copies together.
describe('client parity', () => {
  it('dashboard roles match', () => {
    expect([...DASHBOARD_ROLES].sort()).toEqual(
      [...ACTION_PERMISSIONS['project.viewDashboard']].sort()
    )
  })

  it('upload limits match', () => {
    expect(serverConst('index.ts', 'MAX_UPLOAD_BYTES')).toBe(MAX_UPLOAD_BYTES)
    expect(serverConst('index.ts', 'ALLOWED_MIME_TYPES')).toEqual(new Set(ALLOWED_UPLOAD_TYPES))
  })

  it('project purge grace days match', () => {
    expect(serverConst('index.ts', 'PROJECT_PURGE_GRACE_DAYS')).toBe(PROJECT_DELETION_GRACE_DAYS)
  })

  it('resubmittable statuses match', () => {
    expect(serverConst('index.ts', 'RESUBMITTABLE_STATUSES')).toEqual(
      new Set(RESUBMITTABLE_STATUSES)
    )
  })

  it('default approval threshold matches', () => {
    expect(serverConst('lib/notificationRecipients.ts', 'DEFAULT_APPROVAL_THRESHOLD')).toBe(
      DEFAULT_APPROVAL_THRESHOLD
    )
  })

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

  const committees = ['operations', 'preparation'] as const

  it('corporate-card split follows who can see the committee', () => {
    for (const role of ALL_ROLES)
      for (const c of committees)
        expect(canSplitRequest(role, c)).toBe(canSeeCommitteeRequests(role, c))
  })

  it('approval mail goes to exactly the roles that can final-approve', () => {
    const project = { directorApprovalThreshold: 100_000, usdToKrwRate: 1000 }
    const amounts = [
      [50_000, 0],
      [150_000, 0],
      [0, 50],
      [0, 150]
    ] as const
    for (const c of committees)
      for (const [krw, usd] of amounts) {
        const expected = ALL_ROLES.filter(
          (r) => r !== 'admin' && canFinalApproveRequest(r, c, krw, 100_000, usd, 1000)
        )
        expect(approvalMailRoles(c, false, krw, usd, project).sort()).toEqual(expected.sort())
      }
  })
})
