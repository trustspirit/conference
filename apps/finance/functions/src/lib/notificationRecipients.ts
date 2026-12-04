import { projectAdminUids, resolveProjectRole } from './projectRole'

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
