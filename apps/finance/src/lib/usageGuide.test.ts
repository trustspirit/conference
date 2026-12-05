import { describe, expect, it } from 'vitest'
import type { AppUser } from '../types'
import { ACTION_PERMISSIONS } from './permissions'
import {
  GUIDE_ROLES,
  GUIDE_STAGES,
  guideStartRole,
  roleNotes,
  roleScreens,
  stageActive,
  stageScope
} from './usageGuide'

const cells = (r: Parameters<typeof stageScope>[0], s: 'review' | 'approve', t?: number) =>
  stageScope(r, s, t).map((c) => `${c.committee}:${c.band}:${c.allowed ? 'y' : 'n'}`)

describe('usageGuide', () => {
  it('lists 9 roles without super_admin', () => {
    expect(GUIDE_ROLES).toHaveLength(9)
    expect(GUIDE_ROLES).not.toContain('super_admin' as never)
    expect(GUIDE_STAGES).toEqual(['create', 'review', 'approve', 'settle'])
  })

  it('stageActive mirrors ACTION_PERMISSIONS', () => {
    const map = {
      create: 'request.create',
      review: 'request.review',
      approve: 'request.finalApprove',
      settle: 'request.settle'
    } as const
    for (const r of GUIDE_ROLES)
      for (const s of GUIDE_STAGES)
        expect(stageActive(r, s)).toBe(ACTION_PERMISSIONS[map[s]].includes(r))
  })

  it('computes review scope', () => {
    expect(cells('finance_ops', 'review')).toEqual([
      'operations:below:y',
      'operations:above:y',
      'preparation:below:n',
      'preparation:above:n'
    ])
  })

  it('computes approve scope with threshold', () => {
    expect(cells('approver_ops', 'approve', 600000)).toEqual([
      'operations:below:y',
      'operations:above:n',
      'preparation:below:n',
      'preparation:above:n'
    ])
    expect(cells('session_director', 'approve')).toEqual([
      'operations:below:y',
      'operations:above:y',
      'preparation:below:n',
      'preparation:above:n'
    ])
  })

  it('keeps the above band director-only when the threshold is 0 (USD without a rate)', () => {
    expect(cells('approver_ops', 'approve', 0)).toEqual([
      'operations:below:y',
      'operations:above:n',
      'preparation:below:n',
      'preparation:above:n'
    ])
  })

  it('derives notes', () => {
    expect(roleNotes('finance_prep', 'settle')).not.toContain('settlementReport')
    expect(roleNotes('executive', 'settle')).toContain('settlementReport')
    expect(roleNotes('executive', 'approve')).toContain('directorRequests')
    expect(roleNotes('approver_ops', 'approve')).toContain('directorRequests')
    expect(roleNotes('finance_ops', 'approve')).not.toContain('directorRequests')
    expect(roleNotes('session_director', 'create')).toContain('directorOwnRequests')
    expect(roleNotes('logistic_admin', 'create')).toContain('directorOwnRequests')
    expect(roleNotes('executive', 'create')).not.toContain('directorOwnRequests')
    expect(roleNotes('finance_prep', 'settle')).toContain('forceReject')
    expect(roleNotes('user', 'create')).toContain('vendorRequestsPrepOnly')
    expect(roleNotes('user', 'create')).not.toContain('vendorRequests')
    expect(roleNotes('executive', 'settle')).toEqual(['settlementReport'])
    expect(roleNotes('finance_ops', 'create')).toContain('vendorRequests')
    expect(roleNotes('user', 'create')).toContain('corporateCardRequestsPrepOnly')
    expect(roleNotes('user', 'create')).not.toContain('corporateCardRequests')
    expect(roleNotes('approver_ops', 'approve')).toContain('rejectAboveThreshold')
    expect(roleNotes('session_director', 'approve')).not.toContain('rejectAboveThreshold')
    expect(roleNotes('admin', 'settle')).not.toContain('revertSettlement')
    expect(roleNotes('super_admin', 'settle')).toEqual(
      expect.arrayContaining(['forceReject', 'revertReviewed', 'revertSettlement'])
    )
    expect(roleNotes('executive', 'create')).not.toContain('corporateCardRequests')
    expect(roleNotes('finance_ops', 'review')).toContain('corporateCardSplit')
    expect(roleNotes('approver_ops', 'approve')).toContain('corporateCardSplit')
    expect(roleNotes('user', 'review')).not.toContain('corporateCardSplit')
    expect(roleNotes('finance_prep', 'settle')).toContain('corporateCardSettlement')
    expect(roleNotes('executive', 'settle')).not.toContain('corporateCardSettlement')
  })

  it('lists the screens each role can open, with what it can do there', () => {
    const ids = (r: Parameters<typeof roleScreens>[0]) => roleScreens(r).map((x) => x.id)
    expect(ids('user')).toEqual(['home', 'projects', 'profile', 'guide', 'assistant'])
    expect(ids('finance_ops')).toEqual([
      'home',
      'adminRequests',
      'opsBudget',
      'projects',
      'profile',
      'guide',
      'assistant'
    ])
    const executive = roleScreens('executive')
    expect(executive.find((x) => x.id === 'dashboard')?.details).toEqual(['desc', 'readOnly'])
    expect(executive.find((x) => x.id === 'settlements')?.details).toEqual(['desc', 'readOnly'])
    expect(executive.find((x) => x.id === 'home')?.details).toEqual(['desc', 'tasks', 'budgetCard'])
    expect(roleScreens('admin')[0].details).toContain('joinRequests')
    expect(ids('admin')).not.toContain('archivedReports')
    const sa = roleScreens('system_admin')
    expect(sa.map((x) => x.id)).toEqual([
      'home',
      'adminRequests',
      'settlements',
      'dashboard',
      'opsBudget',
      'members',
      'settings',
      'setupGuide',
      'receipts',
      'archivedReports',
      'projects',
      'profile',
      'guide',
      'assistant'
    ])
    expect(sa.find((x) => x.id === 'members')?.details).toEqual(['desc', 'deleteAccount'])
    expect(sa.find((x) => x.id === 'projects')?.details).toEqual(['desc', 'create'])
    expect(ids('super_admin')).toEqual(expect.arrayContaining(['superAdminUsers', 'roleLabels']))
  })

  it('picks the start role', () => {
    expect(guideStartRole({ systemRole: 'super_admin' } as AppUser, 'admin')).toBe('super_admin')
    expect(guideStartRole({ systemRole: 'admin' } as AppUser, 'admin')).toBe('system_admin')
    expect(guideStartRole(null, null)).toBe('user')
    expect(guideStartRole({ systemRole: 'member' } as AppUser, 'executive')).toBe('executive')
  })
})
