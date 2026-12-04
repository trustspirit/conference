import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../contexts/AuthContext'
import { useProjectRole, effectiveSystemRole } from '../../hooks/useProjectRole'
import { canOpenRoute, type GuardedRoute } from '../../lib/roles'
import { useProject } from '../../contexts/ProjectContext'
import { usePendingSignupCount } from '../../hooks/queries/useUsers'
import { useJoinRequests } from '../../hooks/queries/useSignupRequest'

export interface NavItem {
  to: string
  label: string
  /** Count of things waiting on the viewer at that page. */
  badge?: number
  /** System-wide pages, set apart from the conference's own. */
  system?: boolean
}

type NavSection = 'admin' | 'management'

interface NavItemDef {
  to: string
  labelKey: string
  section: NavSection
  route?: GuardedRoute
  /** Guarded on the system role rather than the project role; the page itself redirects others. */
  superAdminOnly?: boolean
  systemAdminOnly?: boolean
  /**
   * Same gate as SettingsPage: the effective conference role, which already makes
   * super admins and system-admin members 'admin'.
   */
  conferenceAdminOnly?: boolean
}

const NAV_ITEMS: NavItemDef[] = [
  {
    to: '/admin/requests',
    labelKey: 'nav.adminRequests',
    section: 'admin',
    route: 'adminRequests'
  },
  {
    to: '/admin/settlements',
    labelKey: 'nav.settlements',
    section: 'admin',
    route: 'settlements'
  },
  { to: '/admin/dashboard', labelKey: 'nav.dashboard', section: 'admin', route: 'dashboard' },
  { to: '/admin/users', labelKey: 'nav.userManagement', section: 'management', route: 'users' },
  {
    to: '/settings',
    labelKey: 'project.projectSettings',
    section: 'management',
    conferenceAdminOnly: true
  },
  { to: '/admin/receipts', labelKey: 'nav.receipts', section: 'management', route: 'receipts' },
  {
    to: '/admin/archived-reports',
    labelKey: 'archive.title',
    section: 'management',
    systemAdminOnly: true
  },
  {
    to: '/super-admin/users',
    labelKey: 'nav.superAdminUsers',
    section: 'management',
    superAdminOnly: true
  },
  {
    to: '/super-admin/roles',
    labelKey: 'nav.roleLabels',
    section: 'management',
    superAdminOnly: true
  }
]

export interface Navigation {
  admin: NavItem[]
  management: NavItem[]
  userName: string | undefined
  /** super_admin is promoted to the 'admin' project role; the badge should still say super admin. */
  displayRole: string
  isActive: (path: string) => boolean
}

export function useNavigation(): Navigation {
  const { t } = useTranslation()
  const { appUser } = useAuth()
  const { pathname } = useLocation()
  const projectRole = useProjectRole()
  const sys = effectiveSystemRole(appUser)

  const { currentProject } = useProject()

  // Super admins assign every signup on their own page; project admins approve
  // only the requests made for their current project, under members.
  const isSuperAdmin = sys === 'super_admin'
  const isProjectAdmin = !isSuperAdmin && projectRole === 'admin'
  const signupApprovalPath = isSuperAdmin
    ? '/super-admin/users'
    : isProjectAdmin
      ? '/admin/users'
      : null
  const { data: globalPending = 0 } = usePendingSignupCount(isSuperAdmin)
  const { data: joinRequests } = useJoinRequests(isProjectAdmin ? currentProject?.id : undefined)
  // Same filter as AddMemberPanel: assignedProjectCount lags the member write.
  const members = currentProject?.memberRoles ?? {}
  const projectPending = (joinRequests ?? []).filter((u) => !(u.uid in members)).length
  const pendingSignups = isSuperAdmin ? globalPending : projectPending

  const visible = NAV_ITEMS.filter((item) => {
    if (item.superAdminOnly) return sys === 'super_admin'
    if (item.systemAdminOnly) return sys === 'admin' || sys === 'super_admin'
    if (item.conferenceAdminOnly) return projectRole === 'admin'
    return !item.route || canOpenRoute(projectRole, item.route)
  })
  const section = (name: NavSection) =>
    visible
      .filter((item) => item.section === name)
      .map((item) => ({
        to: item.to,
        label: t(item.labelKey),
        badge: item.to === signupApprovalPath && pendingSignups > 0 ? pendingSignups : undefined,
        system: item.superAdminOnly || item.systemAdminOnly
      }))

  return {
    admin: section('admin'),
    management: section('management'),
    userName: appUser?.displayName || appUser?.name || appUser?.email,
    displayRole: sys === 'super_admin' ? 'super_admin' : (projectRole ?? 'user'),
    isActive: (path: string) => pathname === path
  }
}
