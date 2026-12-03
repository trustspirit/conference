import type { AppUser } from '../../types'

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
