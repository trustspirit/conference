import type { AppUser, PaymentRequest, ProjectRole } from '../types'
import { can } from './permissions'
import {
  canApproveDirectorRequest,
  canFinalApproveRequest,
  canReviewCommittee,
  canSeeCommitteeRequests,
  isDirectorRole
} from './roles'

/** Id of the main page's 내 신청 section; /my-requests (old bookmarks, emails) lands on /#my-requests. */
export const MY_REQUESTS_ANCHOR = 'my-requests'

export type HomeTask = 'review' | 'approve' | 'settle' | 'join'
/** Only the tasks the viewer has; a missing key means the task does not apply. */
export type HomeTaskCounts = Partial<Record<HomeTask, number>>

interface TaskInput {
  role: ProjectRole
  uid: string
  openRequests: PaymentRequest[]
  approvedRequests: PaymentRequest[]
  joinRequests: AppUser[]
  memberRoles: Record<string, ProjectRole>
  threshold: number
  usdRate: number
}

/** Same rules as the request page's buttons (requestPermissions.ts), so a count never includes what the viewer can't act on. */
export function homeTaskCounts({
  role,
  uid,
  openRequests,
  approvedRequests,
  joinRequests,
  memberRoles,
  threshold,
  usdRate
}: TaskInput): HomeTaskCounts {
  const counts: HomeTaskCounts = {}
  const others = openRequests.filter((r) => r.requestedBy.uid !== uid)
  if (can(role, 'request.review')) {
    counts.review = others.filter(
      (r) => r.status === 'pending' && canReviewCommittee(role, r.committee)
    ).length
  }
  if (can(role, 'request.finalApprove')) {
    counts.approve = others.filter(
      (r) =>
        r.status === 'reviewed' &&
        canFinalApproveRequest(
          role,
          r.committee,
          r.totalAmount,
          threshold,
          r.totalAmountUsd,
          usdRate
        ) &&
        (!isDirectorRole(memberRoles[r.requestedBy.uid]) || canApproveDirectorRequest(role))
    ).length
  }
  if (can(role, 'request.settle')) {
    counts.settle = approvedRequests.filter((r) =>
      canSeeCommitteeRequests(role, r.committee)
    ).length
  }
  if (role === 'admin') {
    counts.join = joinRequests.filter((u) => !(u.uid in memberRoles)).length
  }
  return counts
}

export interface AmountTotal {
  krw: number
  usd: number
  count: number
}

export interface MyRequestTotals {
  total: AmountTotal
  inProgress: AmountTotal
  approved: AmountTotal
  settled: AmountTotal
  rejected: AmountTotal
}

const zero = (): AmountTotal => ({ krw: 0, usd: 0, count: 0 })

/** Leaves out cancelled requests and originals a resubmission replaced, as the list hides them. */
export function myRequestTotals(requests: PaymentRequest[]): MyRequestTotals {
  const replaced = new Set(requests.map((r) => r.originalRequestId).filter(Boolean))
  const totals: MyRequestTotals = {
    total: zero(),
    inProgress: zero(),
    approved: zero(),
    settled: zero(),
    rejected: zero()
  }
  const add = (bucket: AmountTotal, r: PaymentRequest) => {
    bucket.krw += r.totalAmount || 0
    bucket.usd += r.totalAmountUsd || 0
    bucket.count += 1
  }
  for (const r of requests) {
    if (r.status === 'cancelled' || replaced.has(r.id)) continue
    add(totals.total, r)
    if (r.status === 'pending' || r.status === 'reviewed') add(totals.inProgress, r)
    else if (r.status === 'approved') add(totals.approved, r)
    else if (r.status === 'settled') add(totals.settled, r)
    else add(totals.rejected, r)
  }
  return totals
}
