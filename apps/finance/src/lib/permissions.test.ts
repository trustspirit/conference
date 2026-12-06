import { describe, it, expect } from 'vitest'
import { can } from './permissions'
import { PROJECT_ROLES } from '../../functions/src/shared/roles'
import { canFinalApproveCommittee, canReviewCommittee } from './roles'

describe('ACTION_PERMISSIONS', () => {
  it('user can submit own request', () => {
    expect(can('user', 'request.create')).toBe(true)
  })
  it('user cannot review', () => {
    expect(can('user', 'request.review')).toBe(false)
  })
  it('finance_ops reviews operations only', () => {
    expect(can('finance_ops', 'request.review')).toBe(true)
  })
  it('approver_ops can final-approve', () => {
    expect(can('approver_ops', 'request.finalApprove')).toBe(true)
  })
  it('admin can manage project members', () => {
    expect(can('admin', 'project.manageMembers')).toBe(true)
  })
  it('user cannot manage project members', () => {
    expect(can('user', 'project.manageMembers')).toBe(false)
  })
  it('only admin can edit project settings', () => {
    expect(can('admin', 'project.editSettings')).toBe(true)
    expect(can('finance_prep', 'project.editSettings')).toBe(false)
  })
})

describe('dashboard tabs', () => {
  it.each([
    ['admin', true, true],
    ['finance_ops', false, true],
    ['approver_ops', false, true],
    ['session_director', true, true],
    ['finance_prep', true, false],
    ['executive', true, false],
    ['logistic_admin', true, false],
    ['user', false, false]
  ] as const)('%s → overview %s, ops budget %s', (role, overview, opsBudget) => {
    expect(can(role, 'project.viewDashboard')).toBe(overview)
    expect(can(role, 'opsBudget.access')).toBe(opsBudget)
  })
})

describe('role predicates agree with the matrix', () => {
  const committees = ['operations', 'preparation'] as const
  it.each(PROJECT_ROLES)('%s', (role) => {
    expect(committees.some((c) => canReviewCommittee(role, c))).toBe(can(role, 'request.review'))
    expect(committees.some((c) => canFinalApproveCommittee(role, c))).toBe(
      can(role, 'request.finalApprove')
    )
  })
})
