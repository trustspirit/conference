import type { PaymentRequest, ProjectRole } from '../../types'
import {
  canReviewCommittee,
  canFinalApproveCommittee,
  canFinalApproveRequest,
  canApproveDirectorRequest,
  canForceReject,
  DELETABLE_STATUSES
} from '../../lib/roles'

export interface RequestPermissionInput {
  request: PaymentRequest
  role: ProjectRole
  isSelf: boolean
  isDirectorRequest: boolean
  isSuperAdmin: boolean
  frozen: boolean
  threshold: number
}

export interface RequestPermissions {
  canReview: boolean
  canApprove: boolean
  canReject: boolean
  canForceReject: boolean
  canRollback: boolean
  canDelete: boolean
  canSplit: boolean
}

export function exceedsDirectorThreshold(
  request: Pick<PaymentRequest, 'totalAmount' | 'totalAmountUsd'>,
  threshold: number
) {
  return request.totalAmount > threshold || (request.totalAmountUsd || 0) > 0
}

export function getRequestPermissions({
  request,
  role,
  isSelf,
  isDirectorRequest,
  isSuperAdmin,
  frozen,
  threshold
}: RequestPermissionInput): RequestPermissions {
  const { status, committee } = request
  const directorGateOk = !isDirectorRequest || canApproveDirectorRequest(role)
  const canReview =
    !frozen && status === 'pending' && !isSelf && canReviewCommittee(role, committee)
  const canApprove =
    !frozen &&
    status === 'reviewed' &&
    !isSelf &&
    canFinalApproveRequest(
      role,
      committee,
      request.totalAmount,
      threshold,
      request.totalAmountUsd
    ) &&
    directorGateOk
  // Rejecting has no amount threshold: anyone who may act on the current step may send it back.
  const canReject =
    !frozen &&
    !isSelf &&
    ((status === 'pending' && canReviewCommittee(role, committee)) ||
      (status === 'reviewed' && canFinalApproveCommittee(role, committee) && directorGateOk))

  return {
    canReview,
    canApprove,
    canReject,
    canForceReject: !frozen && status === 'approved' && canForceReject(role),
    canRollback: !frozen && status === 'approved' && isSuperAdmin,
    canDelete: isSuperAdmin && DELETABLE_STATUSES.includes(status),
    canSplit:
      !frozen &&
      !request.isCorporateCard &&
      !request.isVendorRequest &&
      (status === 'pending' || status === 'reviewed') &&
      (canReviewCommittee(role, committee) || canFinalApproveCommittee(role, committee))
  }
}
