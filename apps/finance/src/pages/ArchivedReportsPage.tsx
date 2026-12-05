import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router-dom'
import { Skeleton } from 'trust-ui-react'
import { useAuth } from '../contexts/AuthContext'
import { effectiveSystemRole } from '../hooks/useProjectRole'
import { useProjectSummaries, type ProjectSummary } from '../hooks/queries/useProjects'
import Layout from '../components/Layout'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import EmptyState from '../components/EmptyState'
import LoadErrorBanner from '../components/LoadErrorBanner'
import { ControlSkeleton, StatGridSkeleton, TextSkeleton } from '../components/skeletons'
import FilterChips from '../components/dashboard/FilterChips'
import BudgetGauge from '../components/dashboard/BudgetGauge'
import TabbedCharts from '../components/dashboard/TabbedCharts'
import ArchivedItemList from '../components/dashboard/ArchivedItemList'
import BudgetCodeSummaryTable from '../components/dashboard/BudgetCodeSummaryTable'
import { formatAmount } from '../lib/currency'

function toDate(ts: ProjectSummary['archivedAt']): Date | null {
  if (!ts) return null
  if (ts.toDate) return ts.toDate()
  return ts.seconds ? new Date(ts.seconds * 1000) : null
}

function SummaryView({ summary }: { summary: ProjectSummary }) {
  const { t } = useTranslation()
  const { stats } = summary
  const budget = summary.budgetConfig ?? { totalBudget: 0, byCode: {} }
  const approved = stats.approvedOnly + stats.settled

  return (
    <>
      <div className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label={t('dashboard.totalRequests')}
          value={t('form.itemCount', { count: stats.total })}
        />
        <StatCard
          label={t('dashboard.approvedRequests')}
          value={`${t('form.itemCount', { count: approved })} (${formatAmount(stats.approvedAmount, 'KRW')})`}
          color="green"
        />
        <StatCard
          label={t('dashboard.pendingRequests')}
          value={`${t('form.itemCount', { count: stats.pending })} (${formatAmount(stats.pendingAmount, 'KRW')})`}
          color="yellow"
        />
        <StatCard
          label={t('dashboard.rejectedRequests')}
          value={t('form.itemCount', { count: stats.rejected })}
          color="red"
        />
      </div>
      <div className="mb-6">
        <BudgetGauge
          totalBudget={budget.totalBudget}
          approvedAmount={stats.approvedAmount}
          pendingAmount={stats.pendingAmount + (stats.reviewedAmount ?? 0)}
        />
      </div>
      <BudgetCodeSummaryTable byBudgetCode={stats.byBudgetCode} budgetByCode={budget.byCode} />
      <TabbedCharts
        byCommittee={stats.byCommittee}
        byBudgetCode={stats.byBudgetCode}
        budgetByCode={budget.byCode}
        hasBudget={budget.totalBudget > 0}
        monthlyTrend={stats.monthlyTrend}
        monthlyCount={stats.monthlyCount}
        dailyTrend={stats.dailyTrend}
        dailyCount={stats.dailyCount}
      />
      {summary.items && summary.items.length > 0 && (
        <ArchivedItemList
          items={summary.items}
          truncated={summary.itemsTruncated}
          usdToKrwRate={stats.usdToKrwRate ?? 0}
        />
      )}
    </>
  )
}

export default function ArchivedReportsPage() {
  const { t } = useTranslation()
  const { appUser } = useAuth()
  const sys = effectiveSystemRole(appUser)
  const isAdmin = sys === 'admin' || sys === 'super_admin'
  const {
    data: summaries = [],
    isLoading,
    isLoadingError,
    refetch,
    isFetching
  } = useProjectSummaries(appUser, { enabled: isAdmin })
  const [selectedId, setSelectedId] = useState<string | null>(null)

  if (appUser && !isAdmin) return <Navigate to="/" replace />

  const sorted = [...summaries].sort(
    (a, b) => (toDate(b.archivedAt)?.getTime() ?? 0) - (toDate(a.archivedAt)?.getTime() ?? 0)
  )
  const selected = sorted.find((s) => s.projectId === selectedId) ?? sorted[0]

  return (
    <Layout>
      <PageHeader title={t('archive.title')} description={t('archive.description')} />

      {isLoading ? (
        <div aria-busy="true">
          <div className="mb-3 sm:w-64">
            <ControlSkeleton width="100%" />
          </div>
          <p className="mb-4 text-xs">
            <TextSkeleton w={10} />
          </p>
          <StatGridSkeleton />
          <Skeleton width="100%" height={168} shape="rect" className="mb-6 rounded-lg" />
        </div>
      ) : isLoadingError ? (
        <LoadErrorBanner onRetry={() => refetch()} retrying={isFetching} />
      ) : sorted.length === 0 || !selected ? (
        <EmptyState title={t('archive.empty')} />
      ) : (
        <>
          <FilterChips
            ariaLabel={t('archive.title')}
            value={selected.projectId}
            onChange={setSelectedId}
            options={sorted.map((s) => ({ value: s.projectId, label: s.name }))}
          />
          <p className="mb-4 text-xs text-finance-muted">
            {t('archive.archivedAt', {
              date: toDate(selected.archivedAt)?.toLocaleDateString() ?? '-'
            })}
          </p>
          <SummaryView summary={selected} />
        </>
      )}
    </Layout>
  )
}
