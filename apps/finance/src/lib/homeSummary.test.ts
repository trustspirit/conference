import { describe, it, expect } from 'vitest'
import type { AppUser, PaymentRequest, ProjectRole } from '../types'
import { homeTaskCounts, myRequestTotals } from './homeSummary'

let seq = 0
function req(partial: Partial<PaymentRequest> & { by?: string }): PaymentRequest {
  const { by = 'someone', ...rest } = partial
  seq += 1
  return {
    id: `r${seq}`,
    status: 'pending',
    committee: 'operations',
    totalAmount: 10_000,
    originalRequestId: null,
    requestedBy: { uid: by, name: by, email: `${by}@x` },
    ...rest
  } as PaymentRequest
}

function counts(
  role: ProjectRole,
  open: PaymentRequest[],
  extra: Partial<Parameters<typeof homeTaskCounts>[0]> = {}
) {
  return homeTaskCounts({
    role,
    uid: 'me',
    openRequests: open,
    approvedRequests: [],
    joinRequests: [],
    memberRoles: {},
    threshold: 600_000,
    usdRate: 0,
    ...extra
  })
}

describe('homeTaskCounts', () => {
  it('gives a plain member no tasks at all', () => {
    expect(counts('user', [req({})])).toEqual({})
  })

  it('counts pending requests of the committee finance_ops reviews, not their own', () => {
    const open = [
      req({ committee: 'operations' }),
      req({ committee: 'operations' }),
      req({ committee: 'preparation' }),
      req({ committee: 'operations', by: 'me' }),
      req({ committee: 'operations', status: 'reviewed' })
    ]
    expect(counts('finance_ops', open)).toEqual({ review: 2 })
  })

  it('lets finance_prep review both committees and settle approved requests', () => {
    const open = [req({ committee: 'operations' }), req({ committee: 'preparation' })]
    const approved = [req({ status: 'approved' }), req({ status: 'approved' })]
    expect(counts('finance_prep', open, { approvedRequests: approved })).toEqual({
      review: 2,
      settle: 2
    })
  })

  it('counts only reviewed requests under the threshold for an ops approver', () => {
    const open = [
      req({ status: 'reviewed', totalAmount: 600_000 }),
      req({ status: 'reviewed', totalAmount: 600_001 }),
      req({ status: 'reviewed', totalAmount: 1_000, totalAmountUsd: 5 }),
      req({ status: 'reviewed', committee: 'preparation' }),
      req({ status: 'reviewed', by: 'me' }),
      req({ status: 'pending' })
    ]
    expect(counts('approver_ops', open)).toEqual({ approve: 1 })
  })

  it('counts requests above the threshold for a session director, except directors’ own', () => {
    const open = [
      req({ status: 'reviewed', totalAmount: 900_000 }),
      req({ status: 'reviewed', totalAmount: 900_000, by: 'other-director' })
    ]
    expect(
      counts('session_director', open, {
        memberRoles: { 'other-director': 'logistic_admin' }
      })
    ).toEqual({ approve: 1 })
  })

  it('lets an executive approve directors’ requests', () => {
    const open = [req({ status: 'reviewed', by: 'dir', totalAmount: 900_000 })]
    expect(counts('executive', open, { memberRoles: { dir: 'session_director' } })).toEqual({
      approve: 1
    })
  })

  it('uses the conference threshold', () => {
    const open = [req({ status: 'reviewed', totalAmount: 50_000 })]
    expect(counts('approver_ops', open, { threshold: 10_000 })).toEqual({ approve: 0 })
  })

  it('converts USD at the conference rate', () => {
    const open = [req({ status: 'reviewed', totalAmount: 1_000, totalAmountUsd: 5 })]
    expect(counts('approver_ops', open, { usdRate: 1_400 })).toEqual({ approve: 1 })
  })

  it('counts join requests for a conference admin, minus people already added', () => {
    const joinRequests = [{ uid: 'a' }, { uid: 'b' }] as AppUser[]
    expect(counts('admin', [], { joinRequests, memberRoles: { b: 'user' } })).toEqual({
      review: 0,
      approve: 0,
      settle: 0,
      join: 1
    })
  })
})

describe('myRequestTotals', () => {
  it('sums by stage, skips cancelled and replaced originals, keeps USD apart', () => {
    const rejectedThenResubmitted = req({ status: 'rejected', totalAmount: 7_000 })
    const totals = myRequestTotals([
      req({ status: 'pending', totalAmount: 1_000 }),
      req({ status: 'reviewed', totalAmount: 2_000, totalAmountUsd: 3 }),
      req({ status: 'approved', totalAmount: 4_000 }),
      req({ status: 'settled', totalAmount: 8_000 }),
      req({ status: 'settled', totalAmount: 0, totalAmountUsd: 10.5 }),
      req({ status: 'rejected', totalAmount: 16_000 }),
      req({ status: 'force_rejected', totalAmount: 32_000 }),
      req({ status: 'cancelled', totalAmount: 64_000 }),
      rejectedThenResubmitted,
      req({ status: 'pending', totalAmount: 7_000, originalRequestId: rejectedThenResubmitted.id })
    ])
    expect(totals.total).toEqual({ krw: 70_000, usd: 13.5, count: 8 })
    expect(totals.inProgress).toEqual({ krw: 10_000, usd: 3, count: 3 })
    expect(totals.approved).toEqual({ krw: 4_000, usd: 0, count: 1 })
    expect(totals.settled).toEqual({ krw: 8_000, usd: 10.5, count: 2 })
    expect(totals.rejected).toEqual({ krw: 48_000, usd: 0, count: 2 })
  })
})
