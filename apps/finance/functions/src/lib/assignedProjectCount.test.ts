import { describe, it, expect } from 'vitest'
import { countAssignedProjects, changedMemberUids } from './assignedProjectCount'

describe('countAssignedProjects', () => {
  it('counts every project that lists the uid', () => {
    expect(
      countAssignedProjects(
        [{ u1: 'user', u2: 'admin' }, { u2: 'user' }, { u1: 'executive' }],
        'u1'
      )
    ).toBe(2)
  })

  it('returns 0 for a uid in no project and tolerates missing maps', () => {
    expect(countAssignedProjects([{ u2: 'admin' }, null, undefined], 'u1')).toBe(0)
  })
})

describe('changedMemberUids', () => {
  it('returns added and removed uids but not role changes', () => {
    expect(
      changedMemberUids({ a: 'user', b: 'user', c: 'user' }, { a: 'admin', c: 'user', d: 'user' })
    ).toEqual(['d', 'b'])
  })

  it('returns nothing when membership is unchanged', () => {
    expect(changedMemberUids({ a: 'user' }, { a: 'finance_prep' })).toEqual([])
  })
})
