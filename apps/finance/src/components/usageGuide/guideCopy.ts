import type { TFunction } from 'i18next'
import { roleNameValues } from '../../lib/roleNames'
import type { ProjectRole } from '../../types'
import type { Action } from '../../lib/permissions'
import { canApproveDirectorRequest, canOpenRoute, isDirectorRole } from '../../lib/roles'
import { NAV_ITEMS } from '../../lib/navItems'
import {
  GUIDE_ROLES,
  stageActive,
  stageScope,
  type GuideRole,
  type GuideScreenId,
  type GuideStage
} from '../../lib/usageGuide'

/**
 * Role names are renamable, so copy never spells one out: it interpolates the
 * current role.* names, and any list of roles is derived from the permission code.
 */
export function roleList(t: TFunction, roles: readonly ProjectRole[]): string {
  return roles.map((r) => t(`role.${r}`)).join(t('usageGuide.listSeparator'))
}

export function guideRoleName(t: TFunction, role: GuideRole): string {
  return role === 'system_admin' ? t('usageGuide.systemAdmin') : t(`role.${role}`)
}

export function formatThreshold(t: TFunction, threshold: number): string {
  return t('usageGuide.amount', { amount: threshold.toLocaleString('en-US') })
}

export function stageRoles(stage: GuideStage): ProjectRole[] {
  return GUIDE_ROLES.filter((r) => stageActive(r, stage))
}

/** Roles that can approve above the threshold (or with USD) in at least one committee. */
export function highAmountApprovers(threshold: number): ProjectRole[] {
  return GUIDE_ROLES.filter((r) =>
    stageScope(r, 'approve', threshold).some((c) => c.band === 'above' && c.allowed)
  )
}

export function directorRoles(): ProjectRole[] {
  return GUIDE_ROLES.filter(isDirectorRole)
}

export function directorRequestApprovers(): ProjectRole[] {
  return GUIDE_ROLES.filter(canApproveDirectorRequest)
}

/** The approve stage's amount rule; with the threshold off only USD without a rate is limited. */
export function approveLimitText(t: TFunction, threshold: number): string {
  const highApprovers = roleList(t, highAmountApprovers(threshold))
  return threshold > 0
    ? t('usageGuide.approveLimit', { amount: formatThreshold(t, threshold), highApprovers })
    : t('usageGuide.approveNoLimit', { highApprovers })
}

/** Scope table column headings; with the threshold off the bands are any KRW amount and USD without a rate. */
export function bandLabels(t: TFunction, threshold: number): { below: string; above: string } {
  if (threshold <= 0)
    return { below: t('usageGuide.bandNoLimit'), above: t('usageGuide.bandUsdNoRate') }
  const amount = formatThreshold(t, threshold)
  return {
    below: t('usageGuide.bandBelow', { amount }),
    above: t('usageGuide.bandAbove', { amount })
  }
}

/** Screen where the role does this stage's work, if it can open it. */
export function stageLink(role: ProjectRole, stage: GuideStage): string | undefined {
  if (stage === 'create') return stageActive(role, stage) ? '/request/new' : undefined
  if (stage === 'settle')
    return canOpenRoute(role, 'settlements') ? '/admin/settlements' : undefined
  return stageActive(role, stage) && canOpenRoute(role, 'adminRequests')
    ? '/admin/requests'
    : undefined
}

/** 'request.finalApprove' → 'requestFinalApprove' (locale keys cannot contain dots). */
export function actionKey(action: Action): string {
  const [head, tail] = action.split('.')
  return head + tail.charAt(0).toUpperCase() + tail.slice(1)
}

/** Names shared with other screens, interpolated so the guide follows them. */
export function sharedNames(t: TFunction) {
  return {
    dashboard: t('nav.dashboard'),
    overview: t('dashboard.tabs.overview'),
    opsBudget: t('dashboard.tabs.opsBudget'),
    ops: t('committee.operations'),
    prep: t('committee.preparation'),
    newRequest: t('myRequests.newRequest'),
    headerNewRequest: t('nav.newRequest'),
    myRequests: t('home.mineLocation'),
    adminRequests: t('nav.adminRequests'),
    settlements: t('nav.settlements'),
    ...roleNameValues(t)
  }
}

const SCREEN_NAME_KEYS: Partial<Record<GuideScreenId, string>> = {
  ...Object.fromEntries(NAV_ITEMS.map((item) => [item.id, item.labelKey])),
  home: 'nav.home',
  setupGuide: 'setupGuide.title',
  projects: 'project.switchTitle',
  profile: 'project.personalSettings',
  guide: 'usageGuide.navLabel'
}

/** The name the screen goes by in the menus; dashboard tabs are named with their tab. */
export function screenName(t: TFunction, id: GuideScreenId): string {
  if (id === 'dashboard' || id === 'opsBudget')
    return t('usageGuide.dashboardTab', {
      dashboard: t('nav.dashboard'),
      tab: t(`dashboard.tabs.${id === 'dashboard' ? 'overview' : 'opsBudget'}`)
    })
  const key = SCREEN_NAME_KEYS[id]
  return key ? t(key) : t(`usageGuide.screens.${id}.name`)
}
