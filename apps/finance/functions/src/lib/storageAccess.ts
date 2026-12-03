export const STAFF_ROLES: ReadonlySet<string> = new Set([
  'admin',
  'super_admin',
  'executive',
  'session_director',
  'logistic_admin',
  'finance_prep',
  'finance_ops',
  'approver_ops',
  'approver_prep'
])

export const COMMITTEES: ReadonlySet<string> = new Set(['operations', 'preparation'])

export interface ProjectRoles {
  id: string
  memberRoles: Record<string, string>
}

export interface StorageReadContext {
  uid: string
  systemRole: string | null
  projects: ProjectRoles[]
  /** Projects in which the bank book's owner has filed a request (they may have left since). */
  ownerRequestProjectIds?: string[]
}

function isSystemStaff(systemRole: string | null): boolean {
  return systemRole === 'super_admin' || systemRole === 'admin'
}

function isStaffOf(project: ProjectRoles, uid: string): boolean {
  return STAFF_ROLES.has(project.memberRoles[uid] ?? '')
}

// Staff may read bank books only of payees who share one of their projects.
export function canReadStoragePath(ctx: StorageReadContext, storagePath: string): boolean {
  if (isSystemStaff(ctx.systemRole)) return true

  const bankMatch = storagePath.match(/^(?:vendor-)?bankbook\/([^/]+)\//)
  if (bankMatch) {
    const ownerUid = bankMatch[1]
    if (ownerUid === ctx.uid) return true
    const requestProjects = new Set(ctx.ownerRequestProjectIds ?? [])
    return ctx.projects.some(
      (p) => isStaffOf(p, ctx.uid) && (ownerUid in p.memberRoles || requestProjects.has(p.id))
    )
  }

  const projectMatch = storagePath.match(/^(?:receipts|routemaps)\/([^/]+)\//)
  if (projectMatch) {
    const project = ctx.projects.find((p) => p.id === projectMatch[1])
    // Uploads made before projects existed live under "default" and belong to no project.
    if (!project) return ctx.projects.some((p) => isStaffOf(p, ctx.uid))
    return ctx.uid in project.memberRoles
  }

  return false
}

export function isValidUploadTarget(role: string | null, committee: unknown): committee is string {
  return role != null && typeof committee === 'string' && COMMITTEES.has(committee)
}
