import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Skeleton } from 'trust-ui-react'
import StatCard from '../StatCard'
import { computeCategoryTotals } from './opsBudgetSelectors'
import { krw, usd } from './moneyFormat'
import type { OpsBudgetCategory, OpsBudgetInclusion } from '../../types'

const GRID = 'mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4'

interface Props {
  categories: OpsBudgetCategory[]
  inclusions: OpsBudgetInclusion[]
  unassignedCount: number
  usdToKrwRate: number
  onJumpToPicker: () => void
}

export function OpsBudgetSummaryCardsSkeleton() {
  return (
    <div className={GRID} aria-hidden>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="finance-panel rounded-lg p-4">
          <Skeleton width={72} height={12} />
          <Skeleton className="mt-2" width="70%" height={22} />
          <Skeleton className="mt-3" width="100%" height={2} shape="rect" />
        </div>
      ))}
    </div>
  )
}

export default function OpsBudgetSummaryCards({
  categories,
  inclusions,
  unassignedCount,
  usdToKrwRate,
  onJumpToPicker
}: Props) {
  const { t } = useTranslation()
  const totals = useMemo(
    () => computeCategoryTotals(categories, inclusions, usdToKrwRate),
    [categories, inclusions, usdToKrwRate]
  )
  return (
    <div className={GRID}>
      <StatCard
        label={t('dashboard.opsBudget.totalAllocated')}
        value={krw(totals.grandAllocatedKrw)}
      />
      <StatCard
        label={t('dashboard.opsBudget.totalIncluded')}
        value={krw(totals.grandTotalKrw)}
        sub={totals.grandTotalUsd > 0 ? usd(totals.grandTotalUsd) : undefined}
      />
      <StatCard
        label={t('dashboard.opsBudget.totalRemaining')}
        value={krw(totals.grandRemainingKrw)}
        color={totals.grandRemainingKrw < 0 ? 'red' : undefined}
      />
      <div className="finance-panel flex flex-col rounded-lg p-4">
        <p className="mb-1 text-xs text-finance-muted">
          {t('dashboard.opsBudget.unassignedItems')}
        </p>
        <p className="text-lg font-bold text-finance-text tabular-nums">{unassignedCount}</p>
        <Button
          variant="ghost"
          size="sm"
          onClick={onJumpToPicker}
          className="mt-auto -ml-2 self-start"
        >
          {t('dashboard.opsBudget.viewPicker')}
        </Button>
      </div>
    </div>
  )
}
