import { isCommittee, isRoleKey, type Committee, type SystemRole } from '../shared/roles'

export interface ProjectRoles {
  id: string
  memberRoles: Record<string, string>
}

export interface StorageReadContext {
  uid: string
  systemRole: SystemRole | null
  projects: ProjectRoles[]
  /** Projects in which the bank book's owner has filed a request (they may have left since). */
  ownerRequestProjectIds?: string[]
}

function isSystemStaff(systemRole: SystemRole | null): boolean {
  return systemRole === 'super_admin' || systemRole === 'admin'
}

function isStaffOf(project: ProjectRoles, uid: string): boolean {
  const role = project.memberRoles[uid]
  return isRoleKey(role) && role !== 'user'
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

export function isValidUploadTarget(
  role: string | null,
  committee: unknown
): committee is Committee {
  return role != null && isCommittee(committee)
}
