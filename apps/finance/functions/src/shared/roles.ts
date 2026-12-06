/** Project roles in display order (super_admin is a system role, not listed). */
export const PROJECT_ROLES = [
  'user',
  'finance_ops',
  'finance_prep',
  'approver_ops',
  'approver_prep',
  'session_director',
  'logistic_admin',
  'executive',
  'admin'
] as const
export type ProjectRole = (typeof PROJECT_ROLES)[number]

export const SYSTEM_ROLES = ['super_admin', 'admin', 'member'] as const
export type SystemRole = (typeof SYSTEM_ROLES)[number]

/** Every renamable role: the project roles plus super_admin. */
export const ROLE_KEYS = [...PROJECT_ROLES, 'super_admin'] as const
export type RoleKey = (typeof ROLE_KEYS)[number]

/** Account-level roles: a system admin acts as admin in their own conferences, a super admin in every one. */
export const SYSTEM_GUIDE_ROLES = ['system_admin', 'super_admin'] as const
export type SystemGuideRole = (typeof SYSTEM_GUIDE_ROLES)[number]
export type GuideRole = ProjectRole | SystemGuideRole

export const COMMITTEES = ['operations', 'preparation'] as const
export type Committee = (typeof COMMITTEES)[number]

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value)
}

export const isProjectRole = (value: unknown): value is ProjectRole => isOneOf(PROJECT_ROLES, value)
export const isSystemRole = (value: unknown): value is SystemRole => isOneOf(SYSTEM_ROLES, value)
export const isRoleKey = (value: unknown): value is RoleKey => isOneOf(ROLE_KEYS, value)
export const isGuideRole = (value: unknown): value is GuideRole =>
  isProjectRole(value) || isOneOf(SYSTEM_GUIDE_ROLES, value)
export const isCommittee = (value: unknown): value is Committee => isOneOf(COMMITTEES, value)

/** Default amount threshold: requests above this require director/executive/admin approval */
export const DEFAULT_APPROVAL_THRESHOLD = 600000

function isAdmin(role: ProjectRole): boolean {
  return role === 'admin'
}

/** Can review a specific committee's requests */
export function canReviewCommittee(role: ProjectRole, committee: Committee): boolean {
  if (isAdmin(role) || role === 'finance_prep') return true
  if (role === 'finance_ops' && committee === 'operations') return true
  return false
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

/** Can see a committee's requests in admin views (reviewer or final approver) */
export function canSeeCommitteeRequests(role: ProjectRole, committee: Committee): boolean {
  return canReviewCommittee(role, committee) || canFinalApproveCommittee(role, committee)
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
