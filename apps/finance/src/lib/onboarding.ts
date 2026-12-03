import type { AppUser } from '../types'
import { effectiveSystemRole } from '../hooks/useProjectRole'

export type OnboardingStep = 'basics' | 'bank' | 'bankbook' | 'signature' | 'project'

function isPending(appUser: AppUser): boolean {
  return effectiveSystemRole(appUser) === 'member' && (appUser.assignedProjectCount ?? 0) === 0
}

export function onboardingSteps(appUser: AppUser): OnboardingStep[] {
  const steps: OnboardingStep[] = ['basics', 'bank', 'bankbook', 'signature']
  if (isPending(appUser)) steps.push('project')
  return steps
}

export function missingPaymentInfo(appUser: AppUser): Array<'bank' | 'bankbook' | 'signature'> {
  const missing: Array<'bank' | 'bankbook' | 'signature'> = []
  if (!appUser.bankName || !appUser.bankAccount) missing.push('bank')
  if (!appUser.bankBookPath && !appUser.bankBookUrl) missing.push('bankbook')
  if (!appUser.signature) missing.push('signature')
  return missing
}

/** Step the first-run guide should open on, or null when it should not show. */
export function onboardingStart(appUser: AppUser | null): OnboardingStep | null {
  if (!appUser) return null
  if (!appUser.displayName || !appUser.consentAgreedAt) return 'basics'
  if (appUser.onboardingCompletedAt) return null
  return missingPaymentInfo(appUser)[0] ?? null
}
