import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../contexts/AuthContext'
import ProjectRequestPicker from '../signup/ProjectRequestPicker'
import StepActions from './StepActions'
import StepIntro from './StepIntro'
import type { StepProps } from './types'
import { roleNameValues } from '../../lib/roleNames'

/** Step 5 (pending accounts only): ask to join a project, then wait for approval. */
export default function ProjectStep({ onBack }: StepProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { appUser } = useAuth()
  const toWaiting = () => navigate('/awaiting-assignment', { replace: true })
  const alreadyRequested = !!appUser?.requestedProjectId

  return (
    <div>
      <StepIntro>{t('onboarding.project.why', roleNameValues(t))}</StepIntro>
      <ProjectRequestPicker onRequested={toWaiting} />
      {/* Sending is the picker's own primary action; 다음 only moves on from a request
          already sent. */}
      <StepActions
        onBack={onBack}
        onSkip={alreadyRequested ? undefined : toWaiting}
        onNext={toWaiting}
        hideNext={!alreadyRequested}
      />
    </div>
  )
}
