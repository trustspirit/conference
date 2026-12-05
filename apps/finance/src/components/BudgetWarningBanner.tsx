import { useTranslation } from 'react-i18next'
import { Banner } from 'trust-ui-react'
import type { BudgetUsage } from '../hooks/useBudgetUsage'

interface Props {
  budgetUsage: BudgetUsage | null
  className?: string
}

export default function BudgetWarningBanner({ budgetUsage, className = '' }: Props) {
  const { t } = useTranslation()

  if (!budgetUsage?.warning) return null

  return (
    <Banner
      status={budgetUsage.exceeded ? 'danger' : 'warning'}
      className={className}
      title={
        budgetUsage.exceeded
          ? t('budget.exceeded', { percent: budgetUsage.committedPercent })
          : t('budget.warning', {
              percent: budgetUsage.committedPercent,
              threshold: budgetUsage.warningThreshold
            })
      }
    />
  )
}
