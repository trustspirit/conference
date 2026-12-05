import type { AppUser, Committee, ProjectRole, SystemRole } from '../types'
import { ACTION_PERMISSIONS, can, type Action } from './permissions'
import {
  DEFAULT_APPROVAL_THRESHOLD,
  canCreateVendorRequest,
  canFinalApproveRequest,
  canReviewCommittee,
  canSeeCommitteeRequests,
  effectiveSystemRole,
  isDirectorRole
} from './roles'
import { NAV_ITEMS, navItemVisible, type NavItemId } from './navItems'
import { hasHomeTasks } from './homeSummary'

/** Display order only; everything else about a role is derived from the permission matrix. */
export const GUIDE_ROLES: readonly ProjectRole[] = [
  'user',
  'finance_ops',
  'finance_prep',
  'approver_ops',
  'approver_prep',
  'session_director',
  'logistic_admin',
  'executive',
  'admin'
]

/** Account-level roles: a system admin acts as admin in their own conferences, a super admin in every one. */
export const SYSTEM_GUIDE_ROLES = ['system_admin', 'super_admin'] as const
export type SystemGuideRole = (typeof SYSTEM_GUIDE_ROLES)[number]
export type GuideRole = ProjectRole | SystemGuideRole

function isSystemGuideRole(role: GuideRole): role is SystemGuideRole {
  return (SYSTEM_GUIDE_ROLES as readonly string[]).includes(role)
}

export function guideSystemRole(role: GuideRole): SystemRole {
  if (role === 'super_admin') return 'super_admin'
  return role === 'system_admin' ? 'admin' : 'member'
}

/** The project role a guide role acts with, as effectiveProjectRole resolves it. */
export function guideProjectRole(role: GuideRole): ProjectRole {
  return isSystemGuideRole(role) ? 'admin' : role
}

/** Role chips: the project roles, then the account roles the viewer holds. */
export function pickerRoles(appUser: AppUser | null): GuideRole[] {
  const sys = effectiveSystemRole(appUser)
  if (sys === 'super_admin') return [...GUIDE_ROLES, ...SYSTEM_GUIDE_ROLES]
  if (sys === 'admin') return [...GUIDE_ROLES, 'system_admin']
  return [...GUIDE_ROLES]
}

export type GuideStage = 'create' | 'review' | 'approve' | 'settle'
export const GUIDE_STAGES: readonly GuideStage[] = ['create', 'review', 'approve', 'settle']

const STAGE_ACTION: Record<GuideStage, Action> = {
  create: 'request.create',
  review: 'request.review',
  approve: 'request.finalApprove',
  settle: 'request.settle'
}

export function stageActive(role: ProjectRole, stage: GuideStage): boolean {
  return ACTION_PERMISSIONS[STAGE_ACTION[stage]].includes(role)
}

export interface ScopeCell {
  committee: Committee
  band: 'below' | 'above'
  allowed: boolean
}

const COMMITTEES: readonly Committee[] = ['operations', 'preparation']
const BANDS: readonly ScopeCell['band'][] = ['below', 'above']

/** Which committee and amount band a role can handle at the review or approve stage. */
export function stageScope(
  role: ProjectRole,
  stage: 'review' | 'approve',
  threshold: number = DEFAULT_APPROVAL_THRESHOLD
): ScopeCell[] {
  return COMMITTEES.flatMap((committee) =>
    BANDS.map((band) => ({
      committee,
      band,
      allowed:
        stage === 'review'
          ? canReviewCommittee(role, committee)
          : band === 'below'
            ? canFinalApproveRequest(role, committee, 0, threshold)
            : // USD with no conference rate is above the threshold even when the threshold is 0.
              canFinalApproveRequest(role, committee, threshold + 1, threshold, 1, 0)
    }))
  )
}

export type GuideNote =
  | 'directorRequests'
  | 'directorOwnRequests'
  | 'vendorRequests'
  | 'vendorRequestsPrepOnly'
  | 'forceReject'
  | 'corporateCardRequests'
  | 'corporateCardRequestsPrepOnly'
  | 'corporateCardSplit'
  | 'rejectAboveThreshold'
  | 'deleteRequest'
  | 'revertReviewed'
  | 'revertSettlement'
  | 'corporateCardSettlement'
  | 'settlementReport'

export function roleNotes(guideRole: GuideRole, stage: GuideStage): GuideNote[] {
  const role = guideProjectRole(guideRole)
  const superAdmin = guideRole === 'super_admin'
  const notes: GuideNote[] = []
  if (stage === 'create') {
    if (canCreateVendorRequest(role)) notes.push('vendorRequests', 'corporateCardRequests')
    else if (canCreateVendorRequest(role, 'preparation'))
      notes.push('vendorRequestsPrepOnly', 'corporateCardRequestsPrepOnly')
    // A director's own requests skip the regular approvers (requestPermissions.ts directorGateOk).
    if (isDirectorRole(role)) notes.push('directorOwnRequests')
  }
  if ((stage === 'review' || stage === 'approve') && stageActive(role, stage))
    notes.push('corporateCardSplit')
  if (stage === 'review' && superAdmin) notes.push('deleteRequest')
  if (stage === 'approve' && stageActive(role, 'approve')) {
    // Rejecting has no amount threshold (requestPermissions.ts canReject).
    const limited = stageScope(role, 'approve').some(
      (c, i, cells) => c.band === 'above' && !c.allowed && cells[i - 1].allowed
    )
    if (limited) notes.push('rejectAboveThreshold')
    // Every approver needs to know director-filed requests are limited to a few roles.
    notes.push('directorRequests')
  }
  if (stage === 'settle') {
    // Force reject applies to approved, not-yet-settled requests (requestPermissions.ts: status === 'approved').
    if (can(role, 'request.forceReject')) notes.push('forceReject')
    if (superAdmin) notes.push('revertReviewed')
    if (stageActive(role, 'settle')) notes.push('corporateCardSettlement')
    if (superAdmin) notes.push('revertSettlement')
    if (!stageActive(role, 'settle') && can(role, 'settlement.read')) {
      notes.push('settlementReport')
    }
  }
  return notes
}

export type GuideScreenId =
  | 'home'
  | NavItemId
  | 'opsBudget'
  | 'setupGuide'
  | 'projects'
  | 'profile'
  | 'guide'
  | 'assistant'

export interface GuideScreen {
  id: GuideScreenId
  to?: string
  /** Sentences under usageGuide.screens.<id>: what the page shows, then what this role can do there. */
  details: string[]
}

function navScreens(id: NavItemId, to: string, guideRole: GuideRole): GuideScreen[] {
  const role = guideProjectRole(guideRole)
  const sys = guideSystemRole(guideRole)
  const systemAdmin = sys !== 'member'
  switch (id) {
    case 'adminRequests': {
      const ops = canSeeCommitteeRequests(role, 'operations')
      const prep = canSeeCommitteeRequests(role, 'preparation')
      const scope = ops && prep ? 'scopeAll' : ops ? 'scopeOps' : 'scopePrep'
      return [{ id, to, details: ['desc', scope] }]
    }
    case 'settlements':
      return [
        {
          id,
          to,
          details: [
            'desc',
            can(role, 'settlement.create') ? 'create' : 'readOnly',
            ...(sys === 'super_admin' ? ['revert'] : [])
          ]
        }
      ]
    case 'dashboard': {
      // DashboardPage shows each tab on its own permission; budget settings are admin-only.
      const tabs: GuideScreen[] = []
      if (can(role, 'project.viewDashboard'))
        tabs.push({
          id: 'dashboard',
          to,
          details: ['desc', role === 'admin' ? 'budgetSettings' : 'readOnly']
        })
      if (can(role, 'opsBudget.access'))
        tabs.push({ id: 'opsBudget', to: `${to}?tab=opsBudget`, details: ['desc'] })
      return tabs
    }
    case 'members':
      return [
        {
          id,
          to,
          details: [
            'desc',
            ...(systemAdmin ? ['deleteAccount'] : []),
            ...(sys === 'super_admin' ? ['unassigned'] : [])
          ]
        }
      ]
    case 'settings':
      // ProjectSetupGuidePage has the same gate as SettingsPage.
      return [
        { id, to, details: systemAdmin ? ['desc', 'systemOnly'] : ['desc'] },
        { id: 'setupGuide', to: '/settings/guide', details: ['desc'] }
      ]
    default:
      return [{ id, to, details: ['desc'] }]
  }
}

/** Every screen the role can open, from the navigation's own visibility rules, with what it can do there. */
export function roleScreens(guideRole: GuideRole): GuideScreen[] {
  const role = guideProjectRole(guideRole)
  const sys = guideSystemRole(guideRole)
  return [
    {
      id: 'home',
      to: '/',
      details: [
        'desc',
        ...(hasHomeTasks(role) ? ['tasks'] : []),
        // homeTaskCounts counts join requests for the conference admin only.
        ...(role === 'admin' ? ['joinRequests'] : []),
        ...(can(role, 'project.viewDashboard') ? ['budgetCard'] : [])
      ]
    },
    ...NAV_ITEMS.filter((item) => navItemVisible(item, sys, role)).flatMap((item) =>
      navScreens(item.id, item.to, guideRole)
    ),
    { id: 'projects', details: sys === 'member' ? ['desc'] : ['desc', 'create'] },
    { id: 'profile', to: '/profile', details: ['desc'] },
    { id: 'guide', to: '/guide', details: ['desc'] },
    { id: 'assistant', details: ['desc'] }
  ]
}

export const TABLE_ACTIONS: readonly Action[] = [
  'request.create',
  'request.review',
  'request.finalApprove',
  'request.settle',
  'request.forceReject',
  'project.viewDashboard',
  'opsBudget.access',
  'receipts.access',
  'project.manageMembers',
  'project.editSettings',
  'settlement.read'
]

/** Role chip to preselect: the viewer's own role, account roles first (they act as admin). */
export function guideStartRole(
  appUser: AppUser | null,
  projectRole: ProjectRole | null
): GuideRole {
  const sys = effectiveSystemRole(appUser)
  if (sys === 'super_admin') return 'super_admin'
  if (sys === 'admin') return 'system_admin'
  return projectRole ?? 'user'
}
