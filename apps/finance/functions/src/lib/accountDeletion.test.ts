import { describe, it, expect } from 'vitest'
import { accountDeletionDenial, accountsToPurgeWithProject } from './accountDeletion'

const p = (projectId: string, memberRoles: Record<string, string>) => ({ projectId, memberRoles })

describe('accountDeletionDenial', () => {
  const base = { callerUid: 'c', targetUid: 't', projects: [] }

  it('never allows deleting yourself or a super_admin', () => {
    expect(
      accountDeletionDenial({
        ...base,
        targetUid: 'c',
        callerRole: 'super_admin',
        targetRole: 'member'
      })
    ).toBe('self')
    expect(
      accountDeletionDenial({ ...base, callerRole: 'super_admin', targetRole: 'super_admin' })
    ).toBe('protected_target')
  })

  it('lets super_admin delete admins and system admins delete members', () => {
    expect(
      accountDeletionDenial({ ...base, callerRole: 'super_admin', targetRole: 'admin' })
    ).toBeNull()
    expect(accountDeletionDenial({ ...base, callerRole: 'admin', targetRole: 'member' })).toBeNull()
    expect(accountDeletionDenial({ ...base, callerRole: 'admin', targetRole: 'admin' })).toBe(
      'protected_target'
    )
  })

  it('lets a project admin delete a member only inside projects they run', () => {
    const projects = [p('a', { c: 'admin', t: 'member' })]
    expect(
      accountDeletionDenial({ ...base, callerRole: 'member', targetRole: 'member', projects })
    ).toBeNull()
  })

  it('refuses a project admin when the member also belongs elsewhere', () => {
    const projects = [p('a', { c: 'admin', t: 'member' }), p('b', { t: 'member' })]
    expect(
      accountDeletionDenial({ ...base, callerRole: 'member', targetRole: 'member', projects })
    ).toBe('outside_admin_scope')
  })

  it('refuses a project admin deleting a fellow project admin or a non-member', () => {
    expect(
      accountDeletionDenial({
        ...base,
        callerRole: 'member',
        targetRole: 'member',
        projects: [p('a', { c: 'admin', t: 'admin' })]
      })
    ).toBe('outside_admin_scope')
    expect(
      accountDeletionDenial({
        ...base,
        callerRole: 'member',
        targetRole: 'member',
        projects: [p('a', { c: 'admin' })]
      })
    ).toBe('not_admin')
  })
})

describe('accountsToPurgeWithProject', () => {
  it('keeps system admins and members of other projects', () => {
    const out = accountsToPurgeWithProject({
      projectId: 'x',
      memberUids: ['m1', 'm2', 'adm', 'sup'],
      roles: { m1: 'member', m2: 'member', adm: 'admin', sup: 'super_admin' },
      otherProjects: [p('x', { m1: 'member', m2: 'member' }), p('y', { m2: 'member' })]
    })
    expect(out).toEqual(['m1'])
  })
})
