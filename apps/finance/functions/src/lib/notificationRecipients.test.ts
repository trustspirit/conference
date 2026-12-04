import { describe, it, expect } from 'vitest'
import {
  approvalRequestRecipients,
  weeklyDigestRecipients,
  weeklyDigestSections
} from './notificationRecipients'

describe('approvalRequestRecipients', () => {
  it('mails the approvers when there are any', () => {
    const roles = { ex: 'executive', ad: 'admin', u: 'user' }
    expect(approvalRequestRecipients(roles, ['executive'], [])).toEqual(['ex'])
  })

  it('falls back to stored admins and system-admin members when no approver exists', () => {
    const roles = { ad: 'admin', sys: 'user', u: 'user' }
    expect(approvalRequestRecipients(roles, ['executive'], ['sys', 'outsider'])).toEqual([
      'ad',
      'sys'
    ])
  })
})

describe('weeklyDigestRecipients', () => {
  it('includes stored admins and system-admin members as admins, not plain users', () => {
    const roles = { ad: 'admin', sys: 'user', su: 'finance_ops', fo: 'finance_ops', u: 'user' }
    expect(Object.fromEntries(weeklyDigestRecipients(roles, ['su'], ['sys']))).toEqual({
      ad: 'admin',
      sys: 'admin',
      su: 'admin',
      fo: 'finance_ops'
    })
  })
})

describe('weeklyDigestSections', () => {
  it('counts pending requests of both committees for finance_prep', () => {
    const counts = {
      pending: { operations: 2, preparation: 3 },
      reviewed: { operations: 0, preparation: 0 },
      approvedUnsettled: 1
    }
    expect(weeklyDigestSections('finance_prep', counts)).toEqual([
      { label: '검토 대기', count: 5 },
      { label: '승인 미정산', count: 1 }
    ])
  })
})
