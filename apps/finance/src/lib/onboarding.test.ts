import { describe, it, expect, vi } from 'vitest'
import type { AppUser } from '../types'
// useProjectRole imports the contexts, which initialise Firebase; stub them so the real
// effectiveSystemRole is exercised without a Firebase app.
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({}) }))
vi.mock('../contexts/ProjectContext', () => ({ useProject: () => ({}) }))

import { missingPaymentInfo, onboardingStart, onboardingSteps } from './onboarding'

function user(over: Partial<AppUser> = {}): AppUser {
  return {
    uid: 'u1',
    email: 'a@b.c',
    name: 'A',
    displayName: 'Ann',
    phone: '010',
    bankName: 'Bank',
    bankAccount: '123',
    signature: 'sig',
    bankBookPath: 'path',
    bankBookUrl: '',
    systemRole: 'member',
    assignedProjectCount: 1,
    consentAgreedAt: '2026-01-01',
    ...over
  } as AppUser
}

describe('onboardingStart', () => {
  it('null user -> null', () => expect(onboardingStart(null)).toBeNull())
  it('no displayName -> basics', () =>
    expect(onboardingStart(user({ displayName: '' }))).toBe('basics'))
  it('no consent -> basics even with marker', () =>
    expect(
      onboardingStart(user({ consentAgreedAt: undefined, onboardingCompletedAt: new Date() }))
    ).toBe('basics'))
  it('complete user without marker -> null', () => expect(onboardingStart(user())).toBeNull())
  it('missing bank -> bank', () => expect(onboardingStart(user({ bankName: '' }))).toBe('bank'))
  it('missing only signature -> signature', () =>
    expect(onboardingStart(user({ signature: '' }))).toBe('signature'))
  it('missing bankbook -> bankbook', () =>
    expect(onboardingStart(user({ bankBookPath: '' }))).toBe('bankbook'))
  it('marker set + missing bank -> null', () =>
    expect(onboardingStart(user({ bankName: '', onboardingCompletedAt: '2026-01-01' }))).toBeNull())
  it('pending with everything -> null', () =>
    expect(onboardingStart(user({ assignedProjectCount: 0 }))).toBeNull())
})

describe('onboardingSteps', () => {
  it('pending -> 5 ending project', () => {
    const s = onboardingSteps(user({ assignedProjectCount: 0 }))
    expect(s).toHaveLength(5)
    expect(s[4]).toBe('project')
  })
  it('active member -> 4', () => expect(onboardingSteps(user())).toHaveLength(4))
  it('admin -> 4', () =>
    expect(onboardingSteps(user({ systemRole: 'admin', assignedProjectCount: 0 }))).toHaveLength(4))
})

describe('missingPaymentInfo', () => {
  it('none missing', () => expect(missingPaymentInfo(user())).toEqual([]))
  it('bank needs both fields', () =>
    expect(missingPaymentInfo(user({ bankAccount: '' }))).toEqual(['bank']))
  it('bankbook via url', () =>
    expect(missingPaymentInfo(user({ bankBookPath: '', bankBookUrl: 'u' }))).toEqual([]))
  it('all missing', () =>
    expect(missingPaymentInfo(user({ bankName: '', bankBookPath: '', signature: '' }))).toEqual([
      'bank',
      'bankbook',
      'signature'
    ]))
})
