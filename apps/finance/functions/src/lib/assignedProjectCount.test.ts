import { describe, it, expect } from 'vitest'
import { FieldValue } from 'firebase-admin/firestore'
import { countAssignedProjects, changedMemberUids, assignmentPatch } from './assignedProjectCount'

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

describe('assignmentPatch', () => {
  it('clears the join request once the user has a project', () => {
    const patch = assignmentPatch(2)
    expect(patch.assignedProjectCount).toBe(2)
    expect((patch.requestedProjectId as FieldValue).isEqual(FieldValue.delete())).toBe(true)
    expect((patch.requestedAt as FieldValue).isEqual(FieldValue.delete())).toBe(true)
  })

  it('only sets the count when the user has no project', () => {
    expect(assignmentPatch(0)).toEqual({ assignedProjectCount: 0 })
  })
})
