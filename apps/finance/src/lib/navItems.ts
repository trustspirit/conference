import type { ProjectRole, SystemRole } from '../types'
import { canOpenRoute, type GuardedRoute } from './roles'

export type NavSection = 'admin' | 'management'

export type NavItemId =
  | 'adminRequests'
  | 'settlements'
  | 'dashboard'
  | 'members'
  | 'settings'
  | 'receipts'
  | 'archivedReports'
  | 'superAdminUsers'
  | 'roleLabels'

export interface NavItemDef {
  id: NavItemId
  to: string
  labelKey: string
  section: NavSection
  route?: GuardedRoute
  /** Guarded on the system role rather than the project role; the page itself redirects others. */
  superAdminOnly?: boolean
  systemAdminOnly?: boolean
  /** Same gate as SettingsPage. */
  conferenceAdminOnly?: boolean
}

export const NAV_ITEMS: readonly NavItemDef[] = [
  {
    id: 'adminRequests',
    to: '/admin/requests',
    labelKey: 'nav.adminRequests',
    section: 'admin',
    route: 'adminRequests'
  },
  {
    id: 'settlements',
    to: '/admin/settlements',
    labelKey: 'nav.settlements',
    section: 'admin',
    route: 'settlements'
  },
  {
    id: 'dashboard',
    to: '/admin/dashboard',
    labelKey: 'nav.dashboard',
    section: 'admin',
    route: 'dashboard'
  },
  {
    id: 'members',
    to: '/admin/users',
    labelKey: 'nav.userManagement',
    section: 'management',
    route: 'users'
  },
  {
    id: 'settings',
    to: '/settings',
    labelKey: 'project.projectSettings',
    section: 'management',
    conferenceAdminOnly: true
  },
  {
    id: 'receipts',
    to: '/admin/receipts',
    labelKey: 'nav.receipts',
    section: 'management',
    route: 'receipts'
  },
  {
    id: 'archivedReports',
    to: '/admin/archived-reports',
    labelKey: 'archive.title',
    section: 'management',
    systemAdminOnly: true
  },
  {
    id: 'superAdminUsers',
    to: '/super-admin/users',
    labelKey: 'nav.superAdminUsers',
    section: 'management',
    superAdminOnly: true
  },
  {
    id: 'roleLabels',
    to: '/super-admin/roles',
    labelKey: 'nav.roleLabels',
    section: 'management',
    superAdminOnly: true
  }
]

/** projectRole is the effective one: super admins and system-admin members arrive as 'admin'. */
export function navItemVisible(
  item: NavItemDef,
  sys: SystemRole | null,
  projectRole: ProjectRole | null
): boolean {
  if (item.superAdminOnly) return sys === 'super_admin'
  if (item.systemAdminOnly) return sys === 'admin' || sys === 'super_admin'
  if (item.conferenceAdminOnly) return projectRole === 'admin'
  return !item.route || canOpenRoute(projectRole, item.route)
}
