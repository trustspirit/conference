import type { AppUser, ProjectRole } from '../../types'

export function userDisplayName(user: Pick<AppUser, 'displayName' | 'name' | 'email'>) {
  return user.displayName || user.name || user.email || '-'
}

/** True for a member-level signup that belongs to no project yet (sits on the awaiting screen). */
export function isAwaitingAssignment(user: Pick<AppUser, 'assignedProjectCount' | 'systemRole'>) {
  return (user.assignedProjectCount ?? 0) === 0 && (user.systemRole ?? 'member') === 'member'
}

export function matchesUserSearch(
  user: Pick<AppUser, 'displayName' | 'name' | 'email'>,
  query: string
) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [user.displayName, user.name, user.email].some((v) => (v || '').toLowerCase().includes(q))
}

/**
 * The members list leaves out conference admins: stored admins, and system admins
 * (who are conference admins wherever they are members, whatever is stored).
 */
export function isListedMember(member: {
  projectRole: ProjectRole
  systemRole?: AppUser['systemRole']
}) {
  return (
    member.projectRole !== 'admin' &&
    member.systemRole !== 'admin' &&
    member.systemRole !== 'super_admin'
  )
}
