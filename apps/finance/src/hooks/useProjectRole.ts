import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { AppUser, Project, ProjectRole } from '../types'
import { Action, can } from '../lib/permissions'
import { effectiveSystemRole } from '../lib/roles'

export { effectiveSystemRole }

/**
 * The user's role in a conference, or null when they are not a member.
 * super_admin is 'admin' everywhere; a system admin is 'admin' in every conference
 * they are a member of, whatever memberRoles stores. Same rule as callerProjectRole
 * in firestore.rules and resolveProjectRole in functions/src/lib/projectRole.ts.
 */
export function effectiveProjectRole(
  appUser: AppUser | null | undefined,
  project: Project | null | undefined
): ProjectRole | null {
  if (!appUser || !project) return null
  const sys = effectiveSystemRole(appUser)
  if (sys === 'super_admin') return 'admin'
  const stored = project.memberRoles?.[appUser.uid] ?? null
  if (stored == null) return null
  return sys === 'admin' ? 'admin' : stored
}

export function useProjectRole(): ProjectRole | null {
  const { appUser } = useAuth()
  const { currentProject } = useProject()
  return effectiveProjectRole(appUser, currentProject)
}

export function useCan(action: Action): boolean {
  const role = useProjectRole()
  return can(role, action)
}
