import { AppUser, ProjectRole, Committee, Project, RequestStatus, SystemRole } from '../types'
import { PROJECT_ROLES } from '../../functions/src/shared/roles'
import { ACTION_PERMISSIONS } from './permissions'

export {
  DEFAULT_APPROVAL_THRESHOLD,
  canApproveDirectorRequest,
  canFinalApproveCommittee,
  canFinalApproveRequest,
  canReviewCommittee,
  canSeeCommitteeRequests,
  exceedsApprovalThreshold,
  isDirectorRole,
  krwEquivalent
} from '../../functions/src/shared/roles'
export { RESUBMITTABLE_STATUSES } from '../../functions/src/shared/requestStatus'

export function effectiveSystemRole(appUser: AppUser | null | undefined): SystemRole | null {
  if (!appUser) return null
  return appUser.systemRole ?? null
}

export function approvalUsdRate(project: Pick<Project, 'usdToKrwRate'> | null | undefined): number {
  const rate = project?.usdToKrwRate
  return typeof rate === 'number' && rate > 0 ? rate : 0
}

/** Committee approvers read only their own committee's settlements; other readers see all. */
export function settlementCommitteeScope(role: ProjectRole | null): Committee | undefined {
  if (role === 'approver_ops') return 'operations'
  if (role === 'approver_prep') return 'preparation'
  return undefined
}

/** Can access admin menu (any non-user role) */
export function isStaff(role: ProjectRole): boolean {
  return role !== 'user'
}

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
  adminRequests: PROJECT_ROLES.filter((role) => role !== 'user'),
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
  if (role === 'admin') return true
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
