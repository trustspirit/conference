import { useTranslation } from 'react-i18next'
import { Badge } from 'trust-ui-react'
import ProjectEntryShell from '../components/ProjectEntryShell'
import TextLink from '../components/TextLink'
import ProjectRequestPicker from '../components/signup/ProjectRequestPicker'
import { useAuth } from '../contexts/AuthContext'
import { missingPaymentInfo } from '../lib/onboarding'
import { roleNameValues } from '../lib/roleNames'

export default function AwaitingAssignmentPage() {
  const { t } = useTranslation()
  const { appUser } = useAuth()
  const missing = appUser ? missingPaymentInfo(appUser) : []
  return (
    <ProjectEntryShell
      title={t('awaiting.title', roleNameValues(t))}
      description={t('awaiting.description', roleNameValues(t))}
    >
      <div className="flex items-start gap-3">
        <Badge dot color="warning" className="mt-1.5" />
        <p className="text-sm leading-relaxed text-finance-text">
          {t('awaiting.status', roleNameValues(t))}
        </p>
      </div>
      <ProjectRequestPicker />
      {missing.length > 0 && (
        <div className="mt-6 border-t border-finance-border-soft pt-4">
          <p className="text-xs leading-relaxed text-finance-muted">
            {t('awaiting.missingInfo', {
              items: missing.map((item) => t(`onboarding.steps.${item}`)).join(' · ')
            })}
          </p>
          <TextLink to="/profile" className="mt-2">
            {t('awaiting.missingInfoAction')}
          </TextLink>
        </div>
      )}
    </ProjectEntryShell>
  )
}
