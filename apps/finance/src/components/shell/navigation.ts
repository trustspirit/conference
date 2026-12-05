import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../contexts/AuthContext'
import { useProjectRole, effectiveSystemRole } from '../../hooks/useProjectRole'
import { NAV_ITEMS, navItemVisible, type NavSection } from '../../lib/navItems'
import { useProject } from '../../contexts/ProjectContext'
import { usePendingSignupCount } from '../../hooks/queries/useUsers'
import { useJoinRequests } from '../../hooks/queries/useSignupRequest'

export interface NavItem {
  to: string
  label: string
  /** Count of things waiting on the viewer at that page. */
  badge?: number
  badgeable?: boolean
  /** System-wide pages, set apart from the conference's own. */
  system?: boolean
}

export interface Navigation {
  home: NavItem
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
  const members = currentProject?.memberRoles ?? {}
  const projectPending = (joinRequests ?? []).filter((u) => !(u.uid in members)).length
  const pendingSignups = isSuperAdmin ? globalPending : projectPending

  const visible = NAV_ITEMS.filter((item) => navItemVisible(item, sys, projectRole))
  const section = (name: NavSection) =>
    visible
      .filter((item) => item.section === name)
      .map((item) => ({
        to: item.to,
        label: t(item.labelKey),
        badge: item.to === signupApprovalPath && pendingSignups > 0 ? pendingSignups : undefined,
        badgeable: item.to === signupApprovalPath,
        system: item.superAdminOnly || item.systemAdminOnly
      }))

  return {
    home: { to: '/', label: t('nav.home') },
    admin: section('admin'),
    management: section('management'),
    userName: appUser?.displayName || appUser?.name || appUser?.email,
    displayRole: sys === 'super_admin' ? 'super_admin' : (projectRole ?? 'user'),
    isActive: (path: string) => pathname === path
  }
}
