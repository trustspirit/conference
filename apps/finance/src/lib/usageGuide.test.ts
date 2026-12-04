import { describe, expect, it } from 'vitest'
import type { AppUser } from '../types'
import { ACTION_PERMISSIONS } from './permissions'
import {
  GUIDE_ROLES,
  GUIDE_STAGES,
  guideStartRole,
  roleNotes,
  roleTools,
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
    expect(roleNotes('user', 'create')).toContain('corporateCardRequests')
    expect(roleNotes('executive', 'create')).not.toContain('corporateCardRequests')
    expect(roleNotes('finance_ops', 'review')).toContain('corporateCardSplit')
    expect(roleNotes('approver_ops', 'approve')).toContain('corporateCardSplit')
    expect(roleNotes('user', 'review')).not.toContain('corporateCardSplit')
    expect(roleNotes('finance_prep', 'settle')).toContain('corporateCardSettlement')
    expect(roleNotes('executive', 'settle')).not.toContain('corporateCardSettlement')
  })

  it('derives tools', () => {
    expect(roleTools('user').map((t) => t.id)).toEqual(['profile', 'assistant'])
    const admin = roleTools('admin').map((t) => t.id)
    expect(admin).toContain('members')
    expect(admin).toContain('settings')
    expect(roleTools('finance_ops').map((t) => t.id)).toContain('opsBudget')
    expect(roleTools('admin').find((t) => t.id === 'assistant')?.to).toBeUndefined()
  })

  it('picks the start role', () => {
    const su = { systemRole: 'super_admin' } as AppUser
    expect(guideStartRole(su, null)).toBe('admin')
    expect(guideStartRole(null, null)).toBe('user')
    expect(guideStartRole({ systemRole: 'member' } as AppUser, 'executive')).toBe('executive')
    // The page passes the effective role, so a system-admin member arrives as 'admin'.
    expect(guideStartRole({ systemRole: 'admin' } as AppUser, 'admin')).toBe('admin')
    expect(guideStartRole({ systemRole: 'admin' } as AppUser, null)).toBe('user')
  })
})
