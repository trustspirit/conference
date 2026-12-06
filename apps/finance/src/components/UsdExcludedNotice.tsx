import { useTranslation } from 'react-i18next'
import { useProjectRole } from '../hooks/useProjectRole'
import type { BudgetUsage } from '../lib/budgetUsage'
import { can } from '../lib/permissions'
import { cn } from '../lib/cn'
import { usd } from './dashboard/moneyFormat'
import TextLink from './TextLink'

export const BUDGET_SETTINGS_ID = 'budget-settings'

interface Props {
  usage: BudgetUsage | null
  /** Off where the page already links to the budget settings. */
  linkToSettings?: boolean
  className?: string
}

export default function UsdExcludedNotice({ usage, linkToSettings = true, className }: Props) {
  const { t } = useTranslation()
  const role = useProjectRole()
  if (!usage?.excludedUsd) return null
  return (
    <div
      role="note"
      className={cn('bg-finance-warning-bg px-3 py-2 text-sm text-finance-text', className)}
    >
      <p>{t('budget.usdExcluded', { amount: usd(usage.excludedUsd) })}</p>
      {linkToSettings && can(role, 'project.editSettings') && (
        <TextLink to={`/admin/dashboard?tab=overview#${BUDGET_SETTINGS_ID}`} className="mt-1">
          {t('budget.setRate')}
        </TextLink>
      )}
    </div>
  )
}
