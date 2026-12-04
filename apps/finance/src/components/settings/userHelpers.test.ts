import { describe, it, expect } from 'vitest'
import { isListedMember } from './userHelpers'

describe('isListedMember', () => {
  it('lists plain and staff members', () => {
    expect(isListedMember({ projectRole: 'user', systemRole: 'member' })).toBe(true)
    expect(isListedMember({ projectRole: 'finance_prep', systemRole: 'member' })).toBe(true)
  })

  it('hides conference admins, including system admins whatever their stored role', () => {
    expect(isListedMember({ projectRole: 'admin', systemRole: 'member' })).toBe(false)
    expect(isListedMember({ projectRole: 'user', systemRole: 'admin' })).toBe(false)
    expect(isListedMember({ projectRole: 'user', systemRole: 'super_admin' })).toBe(false)
  })
})
