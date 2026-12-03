import { Badge } from 'trust-ui-react'
import { useTranslation } from 'react-i18next'

export default function CorporateCardBadge({ className = 'ml-1.5' }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <Badge variant="subtle" color="primary" size="sm" className={className}>
      {t('form.requestTypeCorporateCard')}
    </Badge>
  )
}
