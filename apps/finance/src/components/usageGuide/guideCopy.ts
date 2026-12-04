import type { TFunction } from 'i18next'
import type { ProjectRole, SystemRole } from '../../types'
import type { Action } from '../../lib/permissions'
import { canApproveDirectorRequest, canOpenRoute, isDirectorRole } from '../../lib/roles'
import {
  GUIDE_ROLES,
  stageActive,
  stageScope,
  type GuideStage,
  type GuideTool,
  type GuideToolId
} from '../../lib/usageGuide'

/**
 * Role names are renamable, so copy never spells one out: it interpolates the
 * current role.* names, and any list of roles is derived from the permission code.
 */
export function roleList(t: TFunction, roles: readonly ProjectRole[]): string {
  return roles.map((r) => t(`role.${r}`)).join(t('usageGuide.listSeparator'))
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
    opsBudget: t('dashboard.tabs.opsBudget'),
    ops: t('committee.operations'),
    prep: t('committee.preparation')
  }
}

export function toolName(t: TFunction, id: GuideToolId): string {
  return id === 'opsBudget' ? t('dashboard.tabs.opsBudget') : t(`usageGuide.tools.${id}.name`)
}

/**
 * Whether the viewer can follow the tool's link. SettingsPage also requires a
 * system admin account (it redirects everyone else), on top of the project role.
 */
export function toolLinkAllowed(tool: GuideTool, systemRole: SystemRole | null): boolean {
  if (!tool.to) return false
  if (tool.id === 'settings') return systemRole === 'admin' || systemRole === 'super_admin'
  return true
}
