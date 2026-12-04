import { describe, it, expect } from 'vitest'
import { projectAdminUids, resolveProjectRole } from './projectRole'

describe('resolveProjectRole', () => {
  const roles = { sys: 'user', plain: 'user', dir: 'session_director' }

  it('makes super_admin an admin everywhere, member or not', () => {
    expect(resolveProjectRole('super_admin', roles, 'nobody')).toBe('admin')
    expect(resolveProjectRole('super_admin', null, 'nobody')).toBe('admin')
  })

  it('makes a system admin an admin where they are a member, whatever is stored', () => {
    expect(resolveProjectRole('admin', roles, 'sys')).toBe('admin')
    expect(resolveProjectRole('admin', roles, 'dir')).toBe('admin')
  })

  it('gives a system admin no role where they are not a member', () => {
    expect(resolveProjectRole('admin', roles, 'outsider')).toBeNull()
    expect(resolveProjectRole('admin', null, 'outsider')).toBeNull()
  })

  it('returns the stored role for everyone else', () => {
    expect(resolveProjectRole('member', roles, 'plain')).toBe('user')
    expect(resolveProjectRole(null, roles, 'dir')).toBe('session_director')
    expect(resolveProjectRole('member', roles, 'outsider')).toBeNull()
  })
})

describe('projectAdminUids', () => {
  it('lists stored admins plus system-admin members, once each', () => {
    const roles = { a: 'admin', s: 'user', t: 'admin', p: 'finance_prep' }
    expect(projectAdminUids(roles, ['s', 't', 'outsider']).sort()).toEqual(['a', 's', 't'])
  })

  it('ignores system admins who are not members', () => {
    expect(projectAdminUids({ p: 'user' }, ['outsider'])).toEqual([])
    expect(projectAdminUids(null, ['outsider'])).toEqual([])
  })
})
