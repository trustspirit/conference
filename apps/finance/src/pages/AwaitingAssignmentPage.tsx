import { useTranslation } from 'react-i18next'
import { Badge } from 'trust-ui-react'
import ProjectEntryShell from '../components/ProjectEntryShell'
import TextLink from '../components/TextLink'

export default function AwaitingAssignmentPage() {
  const { t } = useTranslation()
  return (
    <ProjectEntryShell title={t('awaiting.title')} description={t('awaiting.description')}>
      <div className="flex items-start gap-3">
        <Badge dot color="warning" className="mt-1.5" />
        <p className="text-sm leading-relaxed text-finance-text">{t('awaiting.status')}</p>
      </div>
      <div className="mt-5 border-t border-finance-border-soft pt-4">
        <p className="text-xs leading-relaxed text-finance-muted">{t('awaiting.profileHint')}</p>
        <TextLink to="/profile" className="mt-2">
          {t('awaiting.profileAction')}
        </TextLink>
      </div>
    </ProjectEntryShell>
  )
}
