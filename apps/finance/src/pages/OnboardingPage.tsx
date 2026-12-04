import { ComponentType, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '@conference/firebase'
import { useAuth } from '../contexts/AuthContext'
import BrandShell from '../components/BrandShell'
import TextLink from '../components/TextLink'
import { PageSkeleton } from '../components/skeletons'
import BasicsStep from '../components/onboarding/BasicsStep'
import BankStep from '../components/onboarding/BankStep'
import BankBookStep from '../components/onboarding/BankBookStep'
import SignatureStep from '../components/onboarding/SignatureStep'
import ProjectStep from '../components/onboarding/ProjectStep'
import type { StepProps } from '../components/onboarding/types'
import {
  OnboardingStep,
  isPending,
  missingPaymentInfo,
  onboardingStart,
  onboardingSteps
} from '../lib/onboarding'
import type { AppUser } from '../types'

/** Steps the guide can show. The project step leaves the guide itself. */
const STEP_COMPONENTS: Record<OnboardingStep, ComponentType<StepProps>> = {
  basics: BasicsStep,
  bank: BankStep,
  bankbook: BankBookStep,
  signature: SignatureStep,
  project: ProjectStep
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
  // Fixed on mount: saving a step updates the user doc, and an admin may assign the
  // user mid-guide; neither may change where the guide is, its length or its end.
  const [start] = useState<OnboardingStep | null>(() => onboardingStart(appUser))
  const [steps] = useState(() => onboardingSteps(appUser))
  const [pending] = useState(() => isPending(appUser))
  const [passedBasics, setPassedBasics] = useState(false)
  // The step lives in ?step= so browser back/forward moves through the guide, but a
  // URL never skips the required basics or goes back past where this visit started.
  const [params, setParams] = useSearchParams()
  const requested = params.get('step') as OnboardingStep | null
  const basicsDone = passedBasics || onboardingStart(appUser) !== 'basics'
  const step =
    basicsDone && requested && start && steps.indexOf(requested) >= steps.indexOf(start)
      ? requested
      : start
  const setStep = (next: OnboardingStep) => setParams({ step: next })
  const markedRef = useRef(!!appUser.onboardingCompletedAt)

  // The guide is shown once: reaching the optional steps marks it done, so closing
  // the tab part-way does not bring it back.
  const markShown = () => {
    if (markedRef.current) return
    markedRef.current = true
    updateDoc(doc(db, 'users', appUser.uid), { onboardingCompletedAt: serverTimestamp() }).catch(
      (error) => {
        console.error('Failed to mark the first-run guide shown:', error)
        markedRef.current = false
      }
    )
  }

  useEffect(() => {
    if (step && step !== 'basics') markShown()
    // markShown only reads a ref and the uid; re-running per step is the intent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])

  if (!step) return <Navigate to="/" replace />
  const Step = STEP_COMPONENTS[step]
  const index = steps.indexOf(step)

  const finish = () => navigate(pending ? '/awaiting-assignment' : '/', { replace: true })
  const goTo = (next: OnboardingStep | undefined) => {
    if (next) setStep(next)
    else finish()
  }
  const goNext = () => {
    if (step === 'basics') setPassedBasics(true)
    if (step === 'basics' && missingPaymentInfo(appUser).length === 0) {
      // Nothing optional to ask for: skip ahead to the project step (pending) or finish.
      markShown()
      goTo(steps.find((s) => s === 'project'))
      return
    }
    goTo(steps[index + 1])
  }
  // No going back past where this visit started (an existing user who opened on
  // the signature step has no basics step to return to).
  const previous = index > steps.indexOf(start as OnboardingStep) ? steps[index - 1] : undefined
  const goBack = previous ? () => setStep(previous) : undefined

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
