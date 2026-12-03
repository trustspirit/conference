export type SystemRole = 'super_admin' | 'admin' | 'member' | null

const PROTECTED_FROM_ADMINS: SystemRole[] = ['admin', 'super_admin']

export interface ProjectMembership {
  projectId: string
  memberRoles: Record<string, unknown> | null | undefined
}

export type DeleteDenial = 'self' | 'protected_target' | 'not_admin' | 'outside_admin_scope'

/**
 * Who may delete whose account. A project admin can only remove someone whose every
 * membership is in a project that admin runs, so no other project loses a member.
 */
export function accountDeletionDenial(params: {
  callerUid: string
  callerRole: SystemRole
  targetUid: string
  targetRole: SystemRole
  projects: ProjectMembership[]
}): DeleteDenial | null {
  const { callerUid, callerRole, targetUid, targetRole, projects } = params
  if (callerUid === targetUid) return 'self'
  if (targetRole === 'super_admin') return 'protected_target'
  if (callerRole === 'super_admin') return null
  if (PROTECTED_FROM_ADMINS.includes(targetRole)) return 'protected_target'
  if (callerRole === 'admin') return null

  const targetProjects = projects.filter((p) => p.memberRoles?.[targetUid] !== undefined)
  if (targetProjects.length === 0) return 'not_admin'
  const runsAll = targetProjects.every(
    (p) => p.memberRoles?.[callerUid] === 'admin' && p.memberRoles?.[targetUid] !== 'admin'
  )
  return runsAll ? null : 'outside_admin_scope'
}

/**
 * Members of a purged project whose accounts go with it: not system admins, and not
 * members of any other project that still exists.
 */
export function accountsToPurgeWithProject(params: {
  projectId: string
  memberUids: string[]
  roles: Record<string, SystemRole>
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
