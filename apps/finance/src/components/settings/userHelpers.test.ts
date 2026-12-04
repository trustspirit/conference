import { describe, it, expect } from 'vitest'
import { isListedMember } from './userHelpers'

describe('isListedMember', () => {
  it('lists plain and staff members', () => {
    expect(isListedMember({ projectRole: 'user', systemRole: 'member' })).toBe(true)
    expect(isListedMember({ projectRole: 'finance_prep', systemRole: 'member' })).toBe(true)
  })

  it('lists a system admin stored with a non-admin role (shown locked as admin)', () => {
    expect(isListedMember({ projectRole: 'user', systemRole: 'admin' })).toBe(true)
  })

  it('hides stored admins and super admins, as before', () => {
    expect(isListedMember({ projectRole: 'admin', systemRole: 'member' })).toBe(false)
    expect(isListedMember({ projectRole: 'admin', systemRole: 'admin' })).toBe(false)
    expect(isListedMember({ projectRole: 'user', systemRole: 'super_admin' })).toBe(false)
  })
})
