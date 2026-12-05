import { describe, it, expect, vi } from 'vitest'
import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import {
  countAssignedProjects,
  changedMemberUids,
  assignmentPatch,
  syncAssignedProjectCounts
} from './assignedProjectCount'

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
    expect((patch.joinRequestDeclined as FieldValue).isEqual(FieldValue.delete())).toBe(true)
  })

  it('only sets the count when the user has no project', () => {
    expect(assignmentPatch(0)).toEqual({ assignedProjectCount: 0 })
  })
})

describe('syncAssignedProjectCounts', () => {
  it('counts from reads inside the transaction and skips deleted users', async () => {
    const tx = {
      get: vi.fn(async () => ({
        docs: [{ u1: 'user' }, { u1: 'admin', u2: 'user' }].map((m) => ({
          data: () => ({ memberRoles: m })
        }))
      })),
      getAll: vi.fn(async () => [{ exists: true }, { exists: false }]),
      update: vi.fn()
    }
    const db = {
      doc: (path: string) => path,
      collection: () => ({ select: () => 'projects' }),
      runTransaction: (fn: (t: typeof tx) => Promise<void>) => fn(tx)
    } as unknown as Firestore

    await syncAssignedProjectCounts(db, ['u1', 'gone'])

    expect(tx.update).toHaveBeenCalledTimes(1)
    expect(tx.update.mock.calls[0][0]).toBe('users/u1')
    expect(
      (tx.update.mock.calls[0][1] as { assignedProjectCount: number }).assignedProjectCount
    ).toBe(2)
  })
})
