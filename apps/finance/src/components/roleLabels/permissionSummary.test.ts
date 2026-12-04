import { describe, it, expect } from 'vitest'
import { GUIDE_ROLES, roleTools, stageActive } from '../../lib/usageGuide'
import { commonToolIds, roleSummary } from './permissionSummary'

describe('roleSummary', () => {
  it('marks the stages each role acts in, from the permission matrix', () => {
    for (const role of GUIDE_ROLES) {
      const summary = roleSummary(role, 600000)
      for (const s of summary.stages) expect(s.active).toBe(stageActive(role, s.stage))
    }
    expect(
      roleSummary('user', 600000)
        .stages.filter((s) => s.active)
        .map((s) => s.stage)
    ).toEqual(['create'])
  })

  it('gives review scope by committee', () => {
    expect(roleSummary('finance_ops', 600000).review).toEqual([
      { committee: 'operations', limited: false }
    ])
    expect(roleSummary('finance_prep', 600000).review.map((c) => c.committee)).toEqual([
      'operations',
      'preparation'
    ])
    expect(roleSummary('user', 600000).review).toEqual([])
  })

  it('marks approvers limited to the threshold', () => {
    expect(roleSummary('approver_ops', 600000).approve).toEqual([
      { committee: 'operations', limited: true }
    ])
    expect(roleSummary('session_director', 600000).approve).toEqual([
      { committee: 'operations', limited: false }
    ])
    expect(roleSummary('executive', 600000).approve).toEqual([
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
      expect(roleSummary(role, 600000).tools).toEqual(expected)
    }
    expect(roleSummary('user', 600000).tools).toEqual([])
  })
})
