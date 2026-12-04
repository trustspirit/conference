import { useTranslation } from 'react-i18next'
import { Banner, Button } from 'trust-ui-react'

export default function LoadErrorBanner({
  onRetry,
  retrying
}: {
  onRetry: () => void
  retrying: boolean
}) {
  const { t } = useTranslation()
  return (
    <Banner
      status="danger"
      role="alert"
      title={t('common.loadError')}
      actions={
        <Button variant="outline" size="sm" onClick={onRetry} loading={retrying}>
          {t('common.retry')}
        </Button>
      }
    />
  )
}
