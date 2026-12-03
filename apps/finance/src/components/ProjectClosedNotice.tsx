import { useTranslation } from 'react-i18next'
import { Banner } from 'trust-ui-react'

export default function ProjectClosedNotice({ className = '' }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <Banner
      role="status"
      status="info"
      className={className}
      title={t('project.closedTitle')}
      description={t('project.closedDescription')}
    />
  )
}
