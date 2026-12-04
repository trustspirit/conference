import { ComponentType, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../contexts/AuthContext'
import BrandShell from '../components/BrandShell'
import TextLink from '../components/TextLink'
import { PageSkeleton } from '../components/skeletons'
import BasicsStep from '../components/onboarding/BasicsStep'
import type { StepProps } from '../components/onboarding/types'
import { OnboardingStep, onboardingStart, onboardingSteps } from '../lib/onboarding'
import type { AppUser } from '../types'

/** Steps the guide can show. A step without a component ends the guide when reached. */
const STEP_COMPONENTS: Partial<Record<OnboardingStep, ComponentType<StepProps>>> = {
  basics: BasicsStep
}

export default function OnboardingPage() {
  const { user, appUser, loading } = useAuth()
  if (loading) return <PageSkeleton />
  if (!user) return <Navigate to="/login" replace />
  if (!appUser) return <PageSkeleton />
  return <OnboardingFlow appUser={appUser} />
}

function OnboardingFlow({ appUser }: { appUser: AppUser }) {
  const { t } = useTranslation()
  const { logout } = useAuth()
  const navigate = useNavigate()
  // Fixed on mount: saving a step updates the user doc, and the guide must not
  // re-decide where it is (or close) because of that.
  const [step, setStep] = useState<OnboardingStep | null>(() => onboardingStart(appUser))

  if (!step) return <Navigate to="/" replace />
  const Step = STEP_COMPONENTS[step]
  if (!Step) return <Navigate to="/" replace />

  const steps = onboardingSteps(appUser)
  const index = steps.indexOf(step)

  const finish = () => navigate('/', { replace: true })
  const goNext = () => {
    const next = steps[index + 1]
    if (next && STEP_COMPONENTS[next]) setStep(next)
    else finish()
  }
  const previous = index > 0 ? steps[index - 1] : undefined
  const goBack = previous && STEP_COMPONENTS[previous] ? () => setStep(previous) : undefined

  return (
    <BrandShell
      title={t(`onboarding.steps.${step}`)}
      description={t('onboarding.progress', { current: index + 1, total: steps.length })}
      headerAction={<TextLink onClick={logout}>{t('common.logout')}</TextLink>}
    >
      <Step key={step} onNext={goNext} onBack={goBack} onSkip={goNext} />
    </BrandShell>
  )
}
