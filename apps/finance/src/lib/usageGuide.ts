import type { AppUser, Committee, ProjectRole } from '../types'
import { ACTION_PERMISSIONS, can, type Action } from './permissions'
import {
  DEFAULT_APPROVAL_THRESHOLD,
  canCreateVendorRequest,
  canFinalApproveRequest,
  canOpenRoute,
  canReviewCommittee,
  effectiveSystemRole,
  isDirectorRole
} from './roles'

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
            : // The 'above' band is "over the threshold or USD": a USD amount keeps it
              // director-only even when the KRW threshold is 0 (disabled).
              canFinalApproveRequest(role, committee, threshold + 1, threshold, 1)
    }))
  )
}

export type GuideNote =
  | 'directorRequests'
  | 'directorOwnRequests'
  | 'vendorRequests'
  | 'vendorRequestsPrepOnly'
  | 'forceReject'
  | 'settlementReport'

export function roleNotes(role: ProjectRole, stage: GuideStage): GuideNote[] {
  const notes: GuideNote[] = []
  if (stage === 'create') {
    if (canCreateVendorRequest(role)) notes.push('vendorRequests')
    else if (canCreateVendorRequest(role, 'preparation')) notes.push('vendorRequestsPrepOnly')
    // A director's own requests skip the regular approvers (requestPermissions.ts directorGateOk).
    if (isDirectorRole(role)) notes.push('directorOwnRequests')
  }
  // Every approver needs to know director-filed requests are limited to a few roles.
  if (stage === 'approve' && stageActive(role, 'approve')) notes.push('directorRequests')
  if (stage === 'settle') {
    // Force reject applies to approved, not-yet-settled requests (requestPermissions.ts: status === 'approved').
    if (can(role, 'request.forceReject')) notes.push('forceReject')
    if (!stageActive(role, 'settle') && can(role, 'settlement.read')) {
      notes.push('settlementReport')
    }
  }
  return notes
}

export type GuideToolId =
  | 'dashboard'
  | 'opsBudget'
  | 'receipts'
  | 'members'
  | 'settings'
  | 'settlementReport'
  | 'profile'
  | 'assistant'

export interface GuideTool {
  id: GuideToolId
  to?: string
}

export function roleTools(role: ProjectRole): GuideTool[] {
  const tools: GuideTool[] = []
  if (can(role, 'project.viewDashboard')) tools.push({ id: 'dashboard', to: '/admin/dashboard' })
  if (can(role, 'opsBudget.access'))
    tools.push({ id: 'opsBudget', to: '/admin/dashboard?tab=opsBudget' })
  if (canOpenRoute(role, 'receipts')) tools.push({ id: 'receipts', to: '/admin/receipts' })
  if (can(role, 'project.manageMembers')) tools.push({ id: 'members', to: '/admin/users' })
  if (can(role, 'project.editSettings')) tools.push({ id: 'settings', to: '/settings' })
  if (canOpenRoute(role, 'settlements'))
    tools.push({ id: 'settlementReport', to: '/admin/settlements' })
  tools.push({ id: 'profile', to: '/profile' }, { id: 'assistant' })
  return tools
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

/** Role chip to preselect: the viewer's own project role (super admins act as admin). */
export function guideStartRole(
  appUser: AppUser | null,
  projectRole: ProjectRole | null
): ProjectRole {
  if (effectiveSystemRole(appUser) === 'super_admin') return 'admin'
  return projectRole ?? 'user'
}
