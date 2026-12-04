import { describe, it, expect } from 'vitest'
import { GUIDE_ROLES, roleTools, stageActive } from '../../lib/usageGuide'
import { commonToolIds, roleSummary } from './permissionSummary'

describe('roleSummary', () => {
  it('marks the stages each role acts in, from the permission matrix', () => {
    for (const role of GUIDE_ROLES) {
      const summary = roleSummary(role)
      for (const s of summary.stages) expect(s.active).toBe(stageActive(role, s.stage))
    }
    expect(
      roleSummary('user')
        .stages.filter((s) => s.active)
        .map((s) => s.stage)
    ).toEqual(['create'])
  })

  it('gives review scope by committee', () => {
    expect(roleSummary('finance_ops').review).toEqual([{ committee: 'operations', limited: false }])
    expect(roleSummary('finance_prep').review.map((c) => c.committee)).toEqual([
      'operations',
      'preparation'
    ])
    expect(roleSummary('user').review).toEqual([])
  })

  it('marks approvers limited to the threshold', () => {
    expect(roleSummary('approver_ops').approve).toEqual([
      { committee: 'operations', limited: true }
    ])
    expect(roleSummary('session_director').approve).toEqual([
      { committee: 'operations', limited: false }
    ])
    expect(roleSummary('executive').approve).toEqual([
      { committee: 'operations', limited: false },
      { committee: 'preparation', limited: false }
    ])
  })

  it('lists only the tools not every role has', () => {
    const common = commonToolIds()
    expect(common).toEqual(expect.arrayContaining(['profile', 'assistant']))
    for (const role of GUIDE_ROLES) {
      const expected = roleTools(role)
        .map((t) => t.id)
        .filter((id) => !common.includes(id))
      expect(roleSummary(role).tools).toEqual(expected)
    }
    expect(roleSummary('user').tools).toEqual([])
  })
})
