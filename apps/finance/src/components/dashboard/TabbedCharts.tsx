import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import Tabs from '../Tabs'
import MonthlyTrendChart from './MonthlyTrendChart'
import CommitteeBarChart from './CommitteeBarChart'
import BudgetCodeBarChart from './BudgetCodeBarChart'

type ChartTab = 'monthly' | 'committee' | 'budgetCode'

export default function TabbedCharts({
  byCommittee,
  byBudgetCode,
  budgetByCode,
  hasBudget,
  monthlyTrend,
  monthlyCount,
  dailyTrend,
  dailyCount
}: {
  byCommittee: Record<string, { count: number; amount: number; approvedAmount: number }>
  byBudgetCode: Record<number, { count: number; amount: number; approvedAmount: number }>
  budgetByCode: Record<number, number>
  hasBudget: boolean
  monthlyTrend?: Record<string, number>
  monthlyCount?: Record<string, number>
  dailyTrend?: Record<string, number>
  dailyCount?: Record<string, number>
}) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<ChartTab>('monthly')

  return (
    <section className="finance-panel mb-6 rounded-lg">
      <Tabs<ChartTab>
        tabs={[
          { key: 'monthly', label: t('dashboard.requestTrend') },
          { key: 'committee', label: t('dashboard.byCommittee') },
          { key: 'budgetCode', label: t('dashboard.byBudgetCode') }
        ]}
        active={tab}
        onChange={setTab}
      />
      <div className="min-h-[340px] p-3 sm:p-4">
        {tab === 'monthly' && (
          <MonthlyTrendChart
            monthlyTrend={monthlyTrend}
            monthlyCount={monthlyCount}
            dailyTrend={dailyTrend}
            dailyCount={dailyCount}
          />
        )}
        {tab === 'committee' && <CommitteeBarChart byCommittee={byCommittee} />}
        {tab === 'budgetCode' && (
          <BudgetCodeBarChart
            byBudgetCode={byBudgetCode}
            budgetByCode={budgetByCode}
            hasBudget={hasBudget}
          />
        )}
      </div>
    </section>
  )
}
