import type { TFunction } from 'i18next'
import type { PaymentRequest, ProjectRole } from '../../types'
import { formatAmount } from '../../lib/currency'
import { roleNameValues } from '../../lib/roleNames'
import {
  krwEquivalent,
  canReviewCommittee,
  canFinalApproveCommittee,
  canFinalApproveRequest,
  canApproveDirectorRequest,
  DELETABLE_STATUSES
} from '../../lib/roles'
import { can } from '../../lib/permissions'

export interface RequestPermissionInput {
  request: PaymentRequest
  role: ProjectRole
  isSelf: boolean
  isDirectorRequest: boolean
  isSuperAdmin: boolean
  frozen: boolean
  threshold: number
  usdRate: number
}

export interface RequestPermissions {
  canReview: boolean
  canApprove: boolean
  canReject: boolean
  canForceReject: boolean
  canRollback: boolean
  canDelete: boolean
  canSplit: boolean
  /** Could act on this step, but the requester is a director: executive/admin only. */
  directorBlocked: boolean
}

export function directorRequiredText(
  t: TFunction,
  request: Pick<PaymentRequest, 'totalAmount' | 'totalAmountUsd'>,
  threshold: number,
  usdRate: number,
  requesterIsDirector = false
): string {
  if (requesterIsDirector) return t('approval.directorRequest', roleNameValues(t))
  const noRate = krwEquivalent(request.totalAmount, request.totalAmountUsd, usdRate) === null
  return t(noRate ? 'approval.directorRequiredNoRate' : 'approval.directorRequired', {
    amount: formatAmount(threshold, 'KRW'),
    ...roleNameValues(t)
  })
}

/** List form: the committee's director only, without the conversion note. */
export function directorRequiredShortText(
  t: TFunction,
  request: Pick<PaymentRequest, 'totalAmount' | 'totalAmountUsd' | 'committee'>,
  threshold: number,
  usdRate: number,
  requesterIsDirector = false
): string {
  const noRate = krwEquivalent(request.totalAmount, request.totalAmountUsd, usdRate) === null
  const roles = roleNameValues(t)
  // A director's own request goes above them, to the executive.
  const director = requesterIsDirector
    ? roles.executive
    : request.committee === 'operations'
      ? roles.session_director
      : roles.logistic_admin
  return t(noRate ? 'approval.directorRequiredShortNoRate' : 'approval.directorRequiredShort', {
    amount: formatAmount(threshold, 'KRW'),
    director
  })
}

export function getRequestPermissions({
  request,
  role,
  isSelf,
  isDirectorRequest,
  isSuperAdmin,
  frozen,
  threshold,
  usdRate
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
      request.totalAmountUsd,
      usdRate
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
    canForceReject: !frozen && status === 'approved' && can(role, 'request.forceReject'),
    canRollback: !frozen && status === 'approved' && isSuperAdmin,
    canDelete: isSuperAdmin && DELETABLE_STATUSES.includes(status),
    canSplit:
      !frozen &&
      !request.isCorporateCard &&
      !request.isVendorRequest &&
      (status === 'pending' || status === 'reviewed') &&
      (canReviewCommittee(role, committee) || canFinalApproveCommittee(role, committee)),
    directorBlocked:
      !frozen &&
      status === 'reviewed' &&
      !isSelf &&
      !directorGateOk &&
      canFinalApproveCommittee(role, committee)
  }
}
