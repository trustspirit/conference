import { projectAdminUids, resolveProjectRole } from './projectRole'

const DEFAULT_APPROVAL_THRESHOLD = 600000

/** Mirrors firestore.rules withinApprovalThreshold: USD without a top-level rate counts as above. */
function exceedsApprovalThreshold(
  totalAmount: number,
  totalAmountUsd: number | undefined,
  project: { directorApprovalThreshold?: unknown; usdToKrwRate?: unknown } | undefined
): boolean {
  const set = project?.directorApprovalThreshold
  const limit = typeof set === 'number' ? set : DEFAULT_APPROVAL_THRESHOLD
  const rate = typeof project?.usdToKrwRate === 'number' ? project.usdToKrwRate : 0
  const usd = totalAmountUsd ?? 0
  if (usd > 0 && !(rate > 0)) return true
  return limit > 0 && totalAmount + usd * rate > limit
}

/** Roles that can final-approve the request, so the approval-request mail reaches only them. */
export function approvalMailRoles(
  committee: string,
  isDirectorRequest: boolean,
  totalAmount: number,
  totalAmountUsd: number | undefined,
  project: { directorApprovalThreshold?: unknown; usdToKrwRate?: unknown } | undefined
): string[] {
  if (isDirectorRequest) return ['executive']
  const director = committee === 'operations' ? 'session_director' : 'logistic_admin'
  if (exceedsApprovalThreshold(totalAmount, totalAmountUsd, project)) return [director, 'executive']
  return [committee === 'operations' ? 'approver_ops' : 'approver_prep', director, 'executive']
}

/** Members holding an approver role, minus the uids that may not act on the request. */
export function approverUids(
  memberRoles: Record<string, unknown> | null | undefined,
  approverRoles: string[],
  excluded: (string | undefined)[]
): string[] {
  return Object.entries(memberRoles ?? {})
    .filter(([, role]) => typeof role === 'string' && approverRoles.includes(role))
    .map(([uid]) => uid)
    .filter((uid) => !excluded.includes(uid))
}

/** Fallback when no approver remains: the conference's admins, minus the excluded uids. */
export function fallbackAdminUids(
  memberRoles: Record<string, unknown> | null | undefined,
  systemAdminUids: string[],
  excluded: (string | undefined)[]
): string[] {
  return projectAdminUids(memberRoles, systemAdminUids).filter((uid) => !excluded.includes(uid))
}

const DIGEST_ROLES = [
  'admin',
  'finance_ops',
  'finance_prep',
  'approver_ops',
  'approver_prep',
  'session_director',
  'logistic_admin',
  'executive'
]

/** Weekly digest recipients (uid → effective project role). */
export function weeklyDigestRecipients(
  memberRoles: Record<string, unknown> | null | undefined,
  superAdminUids: string[],
  systemAdminUids: string[]
): Map<string, string> {
  const supers = new Set(superAdminUids)
  const systemAdmins = new Set(systemAdminUids)
  const recipients = new Map<string, string>()
  for (const uid of Object.keys(memberRoles ?? {})) {
    const systemRole = supers.has(uid) ? 'super_admin' : systemAdmins.has(uid) ? 'admin' : null
    const role = resolveProjectRole(systemRole, memberRoles, uid)
    if (role && DIGEST_ROLES.includes(role)) recipients.set(uid, role)
  }
  return recipients
}

export interface DigestCounts {
  pending: { operations: number; preparation: number }
  reviewed: { operations: number; preparation: number }
  approvedUnsettled: number
}

export function weeklyDigestSections(
  role: string,
  c: DigestCounts
): { label: string; count: number }[] {
  const reviewedTotal = c.reviewed.operations + c.reviewed.preparation
  switch (role) {
    case 'finance_ops':
      return [{ label: '운영위 검토 대기', count: c.pending.operations }]
    case 'finance_prep':
      return [
        { label: '검토 대기', count: c.pending.operations + c.pending.preparation },
        { label: '승인 미정산', count: c.approvedUnsettled }
      ]
    case 'approver_ops':
    case 'session_director':
      return [{ label: '운영위 승인 대기', count: c.reviewed.operations }]
    case 'approver_prep':
    case 'logistic_admin':
      return [{ label: '준비위 승인 대기', count: c.reviewed.preparation }]
    case 'executive':
    case 'admin':
      return [
        { label: '승인 대기', count: reviewedTotal },
        { label: '승인 미정산', count: c.approvedUnsettled }
      ]
    default:
      return []
  }
}
