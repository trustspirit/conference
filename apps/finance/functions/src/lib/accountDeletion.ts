import type { SystemRole } from '../shared/roles'

const PROTECTED_FROM_ADMINS: (SystemRole | null)[] = ['admin', 'super_admin']

export interface ProjectMembership {
  projectId: string
  memberRoles: Record<string, unknown> | null | undefined
}

export type DeleteDenial = 'self' | 'protected_target' | 'not_admin'

/**
 * Only system admins and super_admin delete accounts. Project admins can add any account
 * to their own project, so project membership cannot be what grants this power.
 */
export function accountDeletionDenial(params: {
  callerUid: string
  callerRole: SystemRole | null
  targetUid: string
  targetRole: SystemRole | null
}): DeleteDenial | null {
  const { callerUid, callerRole, targetUid, targetRole } = params
  if (callerUid === targetUid) return 'self'
  if (targetRole === 'super_admin') return 'protected_target'
  if (callerRole === 'super_admin') return null
  if (callerRole !== 'admin') return 'not_admin'
  if (PROTECTED_FROM_ADMINS.includes(targetRole)) return 'protected_target'
  return null
}

/**
 * Members of a purged project whose accounts go with it: not system admins, and not
 * members of any other project that still exists.
 */
export function accountsToPurgeWithProject(params: {
  projectId: string
  memberUids: string[]
  roles: Record<string, SystemRole | null>
  otherProjects: ProjectMembership[]
}): string[] {
  const { projectId, memberUids, roles, otherProjects } = params
  return memberUids.filter((uid) => {
    if (PROTECTED_FROM_ADMINS.includes(roles[uid] ?? null)) return false
    return !otherProjects.some(
      (p) => p.projectId !== projectId && p.memberRoles?.[uid] !== undefined
    )
  })
}
