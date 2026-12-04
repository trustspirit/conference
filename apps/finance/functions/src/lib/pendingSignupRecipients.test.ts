import { describe, it, expect } from 'vitest'
import { resolvePendingSignupRecipients } from './pendingSignupRecipients'

describe('resolvePendingSignupRecipients', () => {
  it('returns every admin of the default project', () => {
    const result = resolvePendingSignupRecipients(
      'p1',
      { a: 'admin', b: 'finance_prep', c: 'admin' },
      ['sa1']
    )
    expect(result.sort()).toEqual(['a', 'c'])
  })

  it('ignores non-admin roles', () => {
    const result = resolvePendingSignupRecipients(
      'p1',
      { a: 'finance_prep', b: 'approver_ops', c: 'executive' },
      ['sa1']
    )
    expect(result).toEqual(['sa1'])
  })

  it('falls back to super admins when the default project has no admin', () => {
    expect(resolvePendingSignupRecipients('p1', {}, ['sa1', 'sa2'])).toEqual(['sa1', 'sa2'])
  })

  it('falls back to super admins when no default project is configured', () => {
    expect(resolvePendingSignupRecipients(null, null, ['sa1'])).toEqual(['sa1'])
  })

  it('falls back to super admins when the default project document is missing', () => {
    expect(resolvePendingSignupRecipients('p1', null, ['sa1'])).toEqual(['sa1'])
  })

  it('returns an empty list when there is nobody to notify', () => {
    expect(resolvePendingSignupRecipients(null, null, [])).toEqual([])
  })

  it('does not fall back when the default project has at least one admin', () => {
    expect(resolvePendingSignupRecipients('p1', { a: 'admin' }, ['sa1'])).toEqual(['a'])
  })

  it('prefers the project-admin branch when a super admin is also a project admin', () => {
    expect(resolvePendingSignupRecipients('p1', { sa1: 'admin' }, ['sa1'])).toEqual(['sa1'])
  })
  it('includes system admins who are members of the project, whatever their stored role', () => {
    const result = resolvePendingSignupRecipients(
      'p1',
      { a: 'admin', s: 'user', p: 'finance_prep' },
      ['sa1'],
      ['s', 'outsider']
    )
    expect(result.sort()).toEqual(['a', 's'])
  })

  it('treats a system-admin member as an admin, so super admins are not the fallback', () => {
    expect(resolvePendingSignupRecipients('p1', { s: 'user' }, ['sa1'], ['s'])).toEqual(['s'])
  })

  it('does not notify system admins outside the project', () => {
    expect(resolvePendingSignupRecipients('p1', { p: 'user' }, ['sa1'], ['outsider'])).toEqual([
      'sa1'
    ])
  })
})
