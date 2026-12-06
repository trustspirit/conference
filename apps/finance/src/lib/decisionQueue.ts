import type { PaymentRequest, ProjectRole, RequestStatus } from '../types'
import {
  canApproveDirectorRequest,
  canFinalApproveRequest,
  canReviewCommittee,
  isDirectorRole
} from './roles'

export type DecisionStage = 'review' | 'approve'

export interface Decider {
  role: ProjectRole
  uid: string
  memberRoles: Record<string, ProjectRole>
  threshold: number
  usdRate: number
}

const STAGE_STATUS: Record<DecisionStage, RequestStatus> = {
  review: 'pending',
  approve: 'reviewed'
}

/** Narrowed to the viewer's turn so the list matches the stage counts. */
export const STAGE_LIST_PATH: Record<DecisionStage, string> = {
  review: '/admin/requests?status=pending&mine=1',
  approve: '/admin/requests?status=reviewed&mine=1'
}

export function stageOf(status: RequestStatus): DecisionStage | null {
  if (status === 'pending') return 'review'
  if (status === 'reviewed') return 'approve'
  return null
}

export const otherStage = (stage: DecisionStage): DecisionStage =>
  stage === 'review' ? 'approve' : 'review'

/** Same rules as the request page's buttons (requestPermissions.ts), so a queue never holds a dead end. */
export function canDecide(stage: DecisionStage, r: PaymentRequest, d: Decider): boolean {
  if (r.status !== STAGE_STATUS[stage] || r.requestedBy.uid === d.uid) return false
  if (stage === 'review') return canReviewCommittee(d.role, r.committee)
  return (
    canFinalApproveRequest(
      d.role,
      r.committee,
      r.totalAmount,
      d.threshold,
      r.totalAmountUsd,
      d.usdRate
    ) &&
    (!isDirectorRole(d.memberRoles[r.requestedBy.uid]) || canApproveDirectorRequest(d.role))
  )
}

export function stageQueue(
  stage: DecisionStage,
  requests: PaymentRequest[],
  d: Decider
): PaymentRequest[] {
  return requests.filter((r) => canDecide(stage, r, d))
}

/**
 * The first id after `currentId` in the run's fixed order that is still waiting, wrapping
 * round so earlier skipped ones come back last; requests filed after the run started follow it.
 */
export function nextInRun(
  runIds: string[],
  waitingIds: string[],
  currentId: string | undefined
): string | null {
  const waiting = new Set(waitingIds)
  if (currentId) waiting.delete(currentId)
  const order = [...runIds, ...waitingIds.filter((id) => !runIds.includes(id))]
  const start = currentId ? order.indexOf(currentId) + 1 : 0
  return [...order.slice(start), ...order.slice(0, start)].find((id) => waiting.has(id)) ?? null
}
