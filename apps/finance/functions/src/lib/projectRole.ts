/**
 * A user's effective role in a project (conference), or null when they are not a
 * member. super_admin is 'admin' everywhere; a system admin is 'admin' in every
 * project they are a member of, whatever memberRoles stores for them.
 * Same rule as callerProjectRole in firestore.rules and effectiveProjectRole in
 * the client's useProjectRole.ts.
 */
export function resolveProjectRole(
  systemRole: unknown,
  memberRoles: Record<string, unknown> | null | undefined,
  uid: string
): string | null {
  if (systemRole === 'super_admin') return 'admin'
  const roles = memberRoles ?? {}
  if (!Object.prototype.hasOwnProperty.call(roles, uid) || roles[uid] == null) return null
  if (systemRole === 'admin') return 'admin'
  return typeof roles[uid] === 'string' ? (roles[uid] as string) : null
}

/** Roles that may open the overall budget dashboard (client: ACTION_PERMISSIONS['project.viewDashboard']). */
export const DASHBOARD_ROLES = [
  'admin',
  'finance_prep',
  'executive',
  'session_director',
  'logistic_admin',
  'approver_prep'
]

/**
 * Members who act as this project's admins: stored 'admin' roles plus system
 * admins who are members. super_admins are not added — callers handle them.
 */
export function projectAdminUids(
  memberRoles: Record<string, unknown> | null | undefined,
  systemAdminUids: string[]
): string[] {
  const roles = memberRoles ?? {}
  const systemAdmins = new Set(systemAdminUids)
  return Object.entries(roles)
    .filter(([uid, role]) => role != null && (role === 'admin' || systemAdmins.has(uid)))
    .map(([uid]) => uid)
}
