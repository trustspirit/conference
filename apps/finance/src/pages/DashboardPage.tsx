import { useTranslation } from 'react-i18next'
import { useEffect, useMemo } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { Skeleton } from 'trust-ui-react'
import { useProject } from '../contexts/ProjectContext'
import { useProjectRole } from '../hooks/useProjectRole'
import Layout from '../components/Layout'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import EmptyState from '../components/EmptyState'
import LoadErrorBanner from '../components/LoadErrorBanner'
import { StatGridSkeleton } from '../components/skeletons'
import BudgetWarningBanner from '../components/BudgetWarningBanner'
import UsdExcludedNotice, { BUDGET_SETTINGS_ID } from '../components/UsdExcludedNotice'
import Tabs, { type TabDef } from '../components/Tabs'
import BudgetGauge from '../components/dashboard/BudgetGauge'
import TextLink from '../components/TextLink'
import TabbedCharts from '../components/dashboard/TabbedCharts'
import BudgetSettingsSection from '../components/dashboard/BudgetSettingsSection'
import OpsBudgetTab from '../components/dashboard/OpsBudgetTab'
import BudgetCodeItemList from '../components/dashboard/BudgetCodeItemList'
import { useRequestsByStatus } from '../hooks/queries/useRequests'
import { BUDGET_STATUSES, toBudgetKrw } from '../lib/budgetUsage'
import { useDashboardStats } from '../hooks/queries/useCloudFunctions'
import { useBudgetUsage } from '../hooks/useBudgetUsage'
import { formatAmount } from '../lib/currency'
import { can } from '../lib/permissions'
import { resolveUsdToKrwRate } from '../components/dashboard/opsBudgetSelectors'

type DashboardTab = 'overview' | 'opsBudget'

function OverviewSkeleton() {
  return (
    <div aria-busy="true">
      <StatGridSkeleton withSub={[2]} />
      <Skeleton width="100%" height={168} shape="rect" className="mb-6 rounded-lg" />
      <Skeleton width="100%" height={386} shape="rect" className="mb-6 rounded-lg" />
      <Skeleton width="100%" height={320} shape="rect" className="mb-6 rounded-lg" />
    </div>
  )
}

function OverviewTab() {
  const { t } = useTranslation()
  const { currentProject } = useProject()
  const budget = currentProject?.budgetConfig ?? { totalBudget: 0, byCode: {} }
  const projectRole = useProjectRole()

  const {
    data: stats,
    isLoading,
    error,
    refetch,
    isFetching
  } = useDashboardStats(currentProject?.id)
  const budgetUsage = useBudgetUsage()
  const { data: requests = [], isLoading: requestsLoading } = useRequestsByStatus(
    currentProject?.id,
    BUDGET_STATUSES
  )
  const usdToKrwRate = resolveUsdToKrwRate(currentProject)
  // Only roles that may write budgetConfig/documentNo (firestore.rules `projects`
  // update); others would hit a silent permission-denied on save.
  const canEditBudget = can(projectRole, 'project.editSettings')
  // The time chart needs per-request KRW; USD items are converted at the
  // project rate, matching the server summary's rounding.
  const gaugeRequests = useMemo(
    () =>
      requests.map((r) => ({
        date: r.date,
        status: r.status,
        totalAmount: r.items.reduce(
          (sum, i) =>
            sum + (i.currency === 'USD' ? toBudgetKrw(0, i.amount, usdToKrwRate) : i.amount),
          0
        )
      })),
    [requests, usdToKrwRate]
  )

  const loaded = !isLoading && !requestsLoading && !!stats
  const { hash } = useLocation()
  const goToBudgetSettings = () =>
    document.getElementById(BUDGET_SETTINGS_ID)?.scrollIntoView({ behavior: 'smooth' })
  useEffect(() => {
    if (loaded && hash === `#${BUDGET_SETTINGS_ID}`)
      document.getElementById(BUDGET_SETTINGS_ID)?.scrollIntoView()
  }, [loaded, hash])

  // The item list grows with requests; holding the skeleton keeps it from pushing what follows.
  if (isLoading || requestsLoading) return <OverviewSkeleton />
  if (error && !stats) return <LoadErrorBanner onRetry={() => refetch()} retrying={isFetching} />
  if (!stats) return <EmptyState title={t('common.noData')} />
  const inProgressAmount = stats.pendingAmount + (stats.reviewedAmount ?? 0)

  return (
    <>
      <BudgetWarningBanner budgetUsage={budgetUsage} className="mb-6" />

      <div className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label={t('dashboard.totalRequests')}
          value={t('form.itemCount', { count: stats.total })}
        />
        <StatCard
          label={t('dashboard.pendingAmount')}
          value={`${t('form.itemCount', { count: stats.pending + (stats.reviewed ?? 0) })} (${formatAmount(inProgressAmount, 'KRW')})`}
          color="yellow"
        />
        <StatCard
          label={t('dashboard.approvedRequests')}
          value={`${t('form.itemCount', { count: stats.approvedOnly + stats.settled })} (${formatAmount(stats.approvedAmount, 'KRW')})`}
          sub={`${t('dashboard.settledCount', { count: stats.settled })} ${formatAmount(stats.settledAmount, 'KRW')} · ${t('dashboard.unsettledCount', { count: stats.approvedOnly })} ${formatAmount(stats.approvedOnlyAmount, 'KRW')}`}
          color="green"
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
          pendingAmount={inProgressAmount}
          requests={gaugeRequests}
        />
        <UsdExcludedNotice usage={budgetUsage} linkToSettings={false} className="mt-2" />
        {canEditBudget && (
          <TextLink className="mt-2" onClick={goToBudgetSettings}>
            {t('dashboard.goToBudgetSettings')}
          </TextLink>
        )}
      </div>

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

      <BudgetCodeItemList requests={requests} usdToKrwRate={usdToKrwRate} />

      {canEditBudget && currentProject && (
        <div id={BUDGET_SETTINGS_ID}>
          <BudgetSettingsSection key={currentProject.id} project={currentProject} />
        </div>
      )}
    </>
  )
}

export default function DashboardPage() {
  const { t } = useTranslation()
  const role = useProjectRole()
  const { currentProject } = useProject()
  const usdToKrwRate = resolveUsdToKrwRate(currentProject)
  const [searchParams, setSearchParams] = useSearchParams()

  const tabs = useMemo<TabDef<DashboardTab>[]>(() => {
    const defs: TabDef<DashboardTab>[] = []
    if (role && can(role, 'project.viewDashboard'))
      defs.push({ key: 'overview', label: t('dashboard.tabs.overview') })
    if (role && can(role, 'opsBudget.access'))
      defs.push({ key: 'opsBudget', label: t('dashboard.tabs.opsBudget') })
    return defs
  }, [role, t])

  const queryTab = searchParams.get('tab')
  const active: DashboardTab | null =
    tabs.find((tab) => tab.key === queryTab)?.key ?? tabs[0]?.key ?? null

  const handleChange = (key: DashboardTab) => {
    const next = new URLSearchParams(searchParams)
    next.set('tab', key)
    setSearchParams(next, { replace: true })
  }

  if (!active) {
    return (
      <Layout>
        <EmptyState title={t('common.permissionDenied')} />
      </Layout>
    )
  }

  return (
    <Layout>
      <PageHeader
        title={t('dashboard.title')}
        description={
          usdToKrwRate > 0
            ? `${t('dashboard.opsBudget.usdRateLabel')} · 1 USD = ${formatAmount(usdToKrwRate, 'KRW')}`
            : undefined
        }
      />
      <Tabs<DashboardTab> tabs={tabs} active={active} onChange={handleChange} />
      <div className="pt-6">
        {active === 'overview' && <OverviewTab />}
        {active === 'opsBudget' && <OpsBudgetTab />}
      </div>
    </Layout>
  )
}
