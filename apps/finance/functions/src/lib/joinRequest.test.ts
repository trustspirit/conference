import { describe, it, expect } from 'vitest'
import { newJoinRequest } from './joinRequest'

const pending = { systemRole: 'member', assignedProjectCount: 0 }

describe('newJoinRequest', () => {
  it('returns the project when first requested', () => {
    expect(
      newJoinRequest(
        { ...pending, requestedProjectId: null },
        { ...pending, requestedProjectId: 'P' }
      )
    ).toBe('P')
    expect(newJoinRequest(pending, { ...pending, requestedProjectId: 'P' })).toBe('P')
  })
  it('returns null when unchanged', () => {
    expect(
      newJoinRequest(
        { ...pending, requestedProjectId: 'P' },
        { ...pending, requestedProjectId: 'P' }
      )
    ).toBeNull()
  })
  it('returns the new project when changed', () => {
    expect(
      newJoinRequest(
        { ...pending, requestedProjectId: 'P' },
        { ...pending, requestedProjectId: 'Q' }
      )
    ).toBe('Q')
  })
  it('returns null when cleared or empty', () => {
    expect(
      newJoinRequest(
        { ...pending, requestedProjectId: 'P' },
        { ...pending, requestedProjectId: null }
      )
    ).toBeNull()
    expect(newJoinRequest(pending, { ...pending, requestedProjectId: '' })).toBeNull()
  })
  it('treats missing role and count as pending', () => {
    expect(newJoinRequest({}, { requestedProjectId: 'P' })).toBe('P')
  })
  it('returns null for active users and admins', () => {
    expect(
      newJoinRequest(pending, {
        systemRole: 'member',
        assignedProjectCount: 1,
        requestedProjectId: 'P'
      })
    ).toBeNull()
    expect(
      newJoinRequest(pending, {
        systemRole: 'admin',
        assignedProjectCount: 0,
        requestedProjectId: 'P'
      })
    ).toBeNull()
  })
  it('returns null when the doc is missing', () => {
    expect(newJoinRequest(undefined, undefined)).toBeNull()
  })
})
