import { describe, it, expect } from 'vitest'
import { publicProjectOf } from './publicProject'

const open = {
  name: 'Seoul 2027',
  visibility: 'public',
  isActive: true,
  closedAt: null,
  memberRoles: { u1: 'admin' },
  opsBudget: { total: 1 },
  approvalThreshold: 100
}

describe('publicProjectOf', () => {
  it('keeps only the name of a public, active, open project', () => {
    expect(publicProjectOf(open)).toEqual({ name: 'Seoul 2027' })
  })

  it('is null when the project is gone or cannot be requested', () => {
    expect(publicProjectOf(undefined)).toBeNull()
    expect(publicProjectOf({ ...open, visibility: 'hidden' })).toBeNull()
    expect(publicProjectOf({ ...open, visibility: undefined })).toBeNull()
    expect(publicProjectOf({ ...open, isActive: false })).toBeNull()
    expect(publicProjectOf({ ...open, closedAt: new Date() })).toBeNull()
    expect(publicProjectOf({ ...open, deletedAt: new Date() })).toBeNull()
  })
})
