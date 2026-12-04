import { AppUser, ProjectRole, Committee, Project, RequestStatus, SystemRole } from '../types'
import { ACTION_PERMISSIONS } from './permissions'

export function effectiveSystemRole(appUser: AppUser | null | undefined): SystemRole | null {
  if (!appUser) return null
  return appUser.systemRole ?? null
}

/** Default amount threshold: requests above this require director/executive/admin approval */
export const DEFAULT_APPROVAL_THRESHOLD = 600000

/** Check if role has admin-level privileges */
export function isAdmin(role: ProjectRole): boolean {
  return role === 'admin'
}

/** Can review requests (finance_ops for operations, finance_prep for all) */
export function canReview(role: ProjectRole): boolean {
  return ['finance_ops', 'finance_prep', 'admin'].includes(role)
}

/** Can review a specific committee's requests */
export function canReviewCommittee(role: ProjectRole, committee: Committee): boolean {
  if (isAdmin(role) || role === 'finance_prep') return true
  if (role === 'finance_ops' && committee === 'operations') return true
  return false
}

/** Can final-approve requests (reviewed->approved) */
export function canFinalApprove(role: ProjectRole): boolean {
  return [
    'approver_ops',
    'approver_prep',
    'session_director',
    'logistic_admin',
    'executive',
    'admin'
  ].includes(role)
}

/** Can final-approve a specific committee's requests (ignoring amount) */
export function canFinalApproveCommittee(role: ProjectRole, committee: Committee): boolean {
  if (isAdmin(role) || role === 'executive') return true
  if (role === 'session_director' && committee === 'operations') return true
  if (role === 'logistic_admin' && committee === 'preparation') return true
  if (role === 'approver_ops' && committee === 'operations') return true
  if (role === 'approver_prep' && committee === 'preparation') return true
  return false
}

/** Only the admin-set top-level rate, the one firestore.rules reads; opsBudget's legacy copy is editable by ops roles. */
export function approvalUsdRate(project: Pick<Project, 'usdToKrwRate'> | null | undefined): number {
  const rate = project?.usdToKrwRate
  return typeof rate === 'number' && rate > 0 ? rate : 0
}

/** KRW total with USD converted at the conference rate; null when USD has no rate to convert with. */
export function krwEquivalent(amount: number, amountUsd = 0, usdRate = 0): number | null {
  if (!(amountUsd > 0)) return amount
  return usdRate > 0 ? amount + amountUsd * usdRate : null
}

/** Mirrors firestore.rules withinApprovalThreshold: an unconvertible USD amount counts as above. */
export function exceedsApprovalThreshold(
  amount: number,
  threshold: number,
  amountUsd = 0,
  usdRate = 0
): boolean {
  const krw = krwEquivalent(amount, amountUsd, usdRate)
  return krw === null || (threshold > 0 && krw > threshold)
}

/** Can final-approve a specific request considering both committee and amount. */
export function canFinalApproveRequest(
  role: ProjectRole,
  committee: Committee,
  amount: number,
  threshold = DEFAULT_APPROVAL_THRESHOLD,
  amountUsd = 0,
  usdRate = 0
): boolean {
  if (!canFinalApproveCommittee(role, committee)) return false
  if (exceedsApprovalThreshold(amount, threshold, amountUsd, usdRate)) {
    return (
      isAdmin(role) ||
      role === 'executive' ||
      role === 'session_director' ||
      role === 'logistic_admin'
    )
  }
  return true
}

/** Roles whose own requests need executive/admin approval (see canApproveDirectorRequest). */
export function isDirectorRole(role: ProjectRole | null | undefined): boolean {
  return role === 'session_director' || role === 'logistic_admin'
}

/** Can final-approve a request filed by a director (session_director/logistic_admin) — only executive/admin */
export function canApproveDirectorRequest(role: ProjectRole): boolean {
  return isAdmin(role) || role === 'executive'
}

/** Can force-reject approved requests (finance_prep, admin only) */
export function canForceReject(role: ProjectRole): boolean {
  return role === 'finance_prep' || isAdmin(role)
}

/** Can see a committee's requests in admin views (reviewer or final approver) */
export function canSeeCommitteeRequests(role: ProjectRole, committee: Committee): boolean {
  return canReviewCommittee(role, committee) || canFinalApproveCommittee(role, committee)
}

/** Can process settlements (create, settle) */
export function canAccessSettlement(role: ProjectRole): boolean {
  return isAdmin(role) || role === 'finance_prep'
}

/** Can access admin menu (any non-user role) */
export function isStaff(role: ProjectRole): boolean {
  return role !== 'user'
}

/** All roles for dropdown (super_admin is NOT included — only settable via Firestore) */
export const ALL_ROLES: ProjectRole[] = [
  'user',
  'finance_ops',
  'approver_ops',
  'finance_prep',
  'approver_prep',
  'session_director',
  'logistic_admin',
  'executive',
  'admin'
]

/**
 * Roles allowed on each role-guarded route. App.tsx guards the routes and the
 * navigation shows a link only when the same check passes, so the two cannot drift.
 */
export type GuardedRoute =
  | 'adminRequests'
  | 'dashboard'
  | 'users'
  | 'receipts'
  | 'settlementCreate'
  | 'settlements'

export const ROUTE_ROLES: Record<GuardedRoute, ProjectRole[]> = {
  adminRequests: ALL_ROLES.filter((role) => role !== 'user'),
  dashboard: [
    ...new Set([
      ...ACTION_PERMISSIONS['project.viewDashboard'],
      ...ACTION_PERMISSIONS['opsBudget.access']
    ])
  ],
  users: ACTION_PERMISSIONS['project.manageMembers'],
  receipts: ACTION_PERMISSIONS['receipts.access'],
  settlementCreate: ACTION_PERMISSIONS['settlement.create'],
  settlements: ACTION_PERMISSIONS['settlement.read']
}

export function canOpenRoute(role: ProjectRole | null, route: GuardedRoute): boolean {
  return role != null && ROUTE_ROLES[route].includes(role)
}

/** Can create vendor requests (prep committee all + ops finance/approver + admins) */
export function canCreateVendorRequest(role: ProjectRole, committee?: Committee): boolean {
  if (isAdmin(role)) return true
  if (
    ['finance_prep', 'approver_prep', 'logistic_admin', 'finance_ops', 'approver_ops'].includes(
      role
    )
  )
    return true
  // General users in preparation committee can also create vendor requests
  if (role === 'user' && committee === 'preparation') return true
  return false
}

/** Statuses a super_admin may permanently delete (initial/terminal states only) */
export const DELETABLE_STATUSES: readonly RequestStatus[] = [
  'pending',
  'rejected',
  'cancelled',
  'force_rejected'
] as const
