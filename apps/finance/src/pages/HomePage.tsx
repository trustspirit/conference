import { useEffect, useId, useMemo } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button, Skeleton } from 'trust-ui-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { useProjectRole } from '../hooks/useProjectRole'
import {
  useApprovedRequests,
  useMyRequests,
  useRequestsByStatus
} from '../hooks/queries/useRequests'
import { useJoinRequests } from '../hooks/queries/useSignupRequest'
import { useBudgetUsage } from '../hooks/useBudgetUsage'
import Layout from '../components/Layout'
import TextLink from '../components/TextLink'
import UsdExcludedNotice from '../components/UsdExcludedNotice'
import LoadErrorBanner from '../components/LoadErrorBanner'
import MyRequestsList from '../components/myRequests/MyRequestsList'
import { HomeSkeleton, TextSkeleton } from '../components/skeletons'
import { can } from '../lib/permissions'
import { approvalUsdRate, DEFAULT_APPROVAL_THRESHOLD } from '../lib/roles'
import { isProjectClosed } from '../lib/projectClosed'
import { missingPaymentInfo } from '../lib/onboarding'
import { formatAmount } from '../lib/currency'
import {
  MY_REQUESTS_ANCHOR,
  hasHomeTasks,
  homeTaskCounts,
  myRequestTotals,
  type AmountTotal,
  type HomeTask
} from '../lib/homeSummary'
import { STAGE_LIST_PATH } from '../lib/decisionQueue'
import StageDoneNotice from '../components/requestDetail/StageDoneNotice'
import type { PaymentRequest, RequestStatus } from '../types'
import { cn } from '../lib/cn'

const OPEN_STATUSES: readonly RequestStatus[] = ['pending', 'reviewed']

const TASK_LINKS: Record<HomeTask, string> = {
  ...STAGE_LIST_PATH,
  settle: '/admin/settlement/new',
  join: '/admin/users'
}
const TASK_ORDER: HomeTask[] = ['review', 'approve', 'settle', 'join']

function Section({
  id: anchor,
  title,
  children
}: {
  id?: string
  title: string
  children: React.ReactNode
}) {
  const id = useId()
  return (
    <section id={anchor} aria-labelledby={id}>
      <h2 id={id} className="mb-3 text-base font-semibold text-finance-text">
        {title}
      </h2>
      {children}
    </section>
  )
}

function Tasks({
  counts,
  failed,
  onRetry,
  retrying
}: {
  counts: Partial<Record<HomeTask, number>>
  failed: boolean
  onRetry: () => void
  retrying: boolean
}) {
  const { t } = useTranslation()
  const tasks = TASK_ORDER.filter((task) => counts[task] !== undefined)
  const anything = tasks.some((task) => (counts[task] ?? 0) > 0)
  return (
    <Section title={t('home.tasksTitle')}>
      {failed ? (
        <LoadErrorBanner onRetry={onRetry} retrying={retrying} />
      ) : anything ? (
        <ul className="divide-y divide-finance-border border-y border-finance-border">
          {tasks.map((task) => {
            const n = counts[task] ?? 0
            return (
              <li key={task}>
                <Link
                  to={TASK_LINKS[task]}
                  className="flex items-center justify-between gap-4 py-4 transition-colors hover:bg-finance-primary-subtle focus-visible:bg-finance-primary-subtle focus-visible:outline-none"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-finance-text">
                      {t(`home.tasks.${task}`)}
                    </span>
                    <span className="mt-0.5 block text-xs text-finance-muted">
                      {t(`home.taskHints.${task}`)}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'shrink-0 pr-1 text-3xl font-semibold tabular-nums',
                      n > 0 ? 'text-finance-primary' : 'text-finance-muted'
                    )}
                  >
                    {n}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="border-y border-finance-border py-4 text-sm text-finance-muted">
          {t('home.noTasks')}
        </p>
      )}
    </Section>
  )
}

function Stage({
  stage,
  total,
  countOnly = false
}: {
  stage: 'inProgress' | 'approved' | 'settled' | 'rejected'
  total: AmountTotal
  countOnly?: boolean
}) {
  const { t } = useTranslation()
  const count = t('home.count', { count: total.count })
  return (
    <div data-testid={`stage-${stage}`} className="min-w-0">
      <dt className="text-xs text-finance-muted">{t(`home.stages.${stage}`)}</dt>
      {countOnly ? (
        <dd className="mt-1 break-words text-lg font-semibold tabular-nums text-finance-text">
          {count}
        </dd>
      ) : (
        <>
          <dd className="mt-1 break-words text-lg font-semibold tabular-nums text-finance-text">
            {formatAmount(total.krw, 'KRW')}
          </dd>
          {total.usd > 0 && (
            <dd className="break-words text-sm font-medium tabular-nums text-finance-text">
              {formatAmount(total.usd, 'USD')}
            </dd>
          )}
          <dd className="mt-0.5 text-xs tabular-nums text-finance-muted">
            {stage === 'inProgress'
              ? t('home.inProgressHint', {
                  countLabel: count,
                  pending: t('status.pending'),
                  reviewed: t('status.reviewed')
                })
              : count}
          </dd>
        </>
      )}
    </div>
  )
}

function Totals({ requests }: { requests: PaymentRequest[] }) {
  const { t } = useTranslation()
  const totals = useMemo(() => myRequestTotals(requests), [requests])
  return (
    <dl className="mb-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-finance-border py-4 lg:grid-cols-5">
      <div
        data-testid="total-requested"
        className="col-span-2 min-w-0 border-b border-finance-border-soft pb-4 lg:col-span-1 lg:border-0 lg:pb-0"
      >
        <dt className="text-xs text-finance-muted">{t('home.totalRequested')}</dt>
        <dd className="mt-1 break-words text-3xl font-semibold tabular-nums text-finance-primary lg:text-lg">
          {formatAmount(totals.total.krw, 'KRW')}
        </dd>
        {totals.total.usd > 0 && (
          <dd className="break-words text-xl font-semibold tabular-nums text-finance-primary lg:text-sm">
            {formatAmount(totals.total.usd, 'USD')}
          </dd>
        )}
        <dd className="mt-0.5 text-xs tabular-nums text-finance-muted">
          {t('home.count', { count: totals.total.count })}
        </dd>
      </div>
      <Stage stage="inProgress" total={totals.inProgress} />
      <Stage stage="approved" total={totals.approved} />
      <Stage stage="settled" total={totals.settled} />
      <Stage stage="rejected" total={totals.rejected} countOnly />
    </dl>
  )
}

function Budget({ totalBudget }: { totalBudget: number }) {
  const { t } = useTranslation()
  const usage = useBudgetUsage()
  const barColor = usage?.exceeded
    ? 'bg-finance-danger'
    : usage?.warning
      ? 'bg-finance-warning'
      : 'bg-finance-primary'
  const spentWidth = Math.min(Math.max(usage?.percent ?? 0, 0), 100)
  const inProgressWidth = Math.max(Math.min(usage?.committedPercent ?? 0, 100) - spentWidth, 0)
  return (
    <Section title={t('home.budgetTitle')}>
      <div className="border-y border-finance-border py-4">
        {usage ? (
          <>
            <p className="flex items-baseline gap-2">
              <span className="text-3xl font-semibold tabular-nums text-finance-primary">
                {usage.percent}%
              </span>
              <span className="text-sm text-finance-muted">{t('home.budgetUsed')}</span>
            </p>
            <div aria-hidden="true" className="mt-3 flex h-1.5 w-full bg-finance-border-soft">
              <div className={cn('h-full', barColor)} style={{ width: `${spentWidth}%` }} />
              <div className="h-full bg-finance-neutral" style={{ width: `${inProgressWidth}%` }} />
            </div>
            <p className="mt-2 text-xs tabular-nums text-finance-muted">
              {t('home.budgetAmounts', {
                used: formatAmount(usage.spentAmount, 'KRW'),
                inProgress: formatAmount(usage.inProgressAmount, 'KRW'),
                total: formatAmount(totalBudget, 'KRW')
              })}
            </p>
            <UsdExcludedNotice usage={usage} className="mt-3" />
          </>
        ) : totalBudget > 0 ? (
          <div aria-busy="true">
            <p className="flex items-baseline gap-2">
              <TextSkeleton w={2} className="text-3xl font-semibold" />
              <TextSkeleton w={4} className="text-sm" />
            </p>
            <Skeleton className="mt-3" width="100%" height={6} shape="rect" />
            <p className="mt-2 text-xs">
              <TextSkeleton w={14} />
            </p>
          </div>
        ) : (
          <p className="text-sm text-finance-muted">{t('home.budgetNotSet')}</p>
        )}
        <TextLink to="/admin/dashboard" className="mt-3">
          {t('home.toDashboard')}
        </TextLink>
      </div>
    </Section>
  )
}

export default function HomePage() {
  const { t } = useTranslation()
  const { user, appUser } = useAuth()
  const { currentProject, loading: projectsLoading } = useProject()
  const role = useProjectRole()
  const projectId = currentProject?.id
  const uid = user?.uid

  const closed = isProjectClosed(currentProject)
  const canCreate = can(role, 'request.create') && !closed
  const needsOpen = can(role, 'request.review') || can(role, 'request.finalApprove')
  const canSettle = can(role, 'request.settle')
  const isConferenceAdmin = role === 'admin'
  const showTasks = !closed && hasHomeTasks(role)

  const mine = useMyRequests(projectId, uid)
  // Same query (and cache) as the request page's approval queue.
  const open = useRequestsByStatus(projectId, OPEN_STATUSES, { enabled: showTasks && needsOpen })
  // Same query as the 정산 page; staff-only, so off for everyone else.
  const approved = useApprovedRequests(showTasks && canSettle ? projectId : undefined)
  const joins = useJoinRequests(showTasks && isConferenceAdmin ? projectId : undefined)

  const counts = useMemo(
    () =>
      role && uid
        ? homeTaskCounts({
            role,
            uid,
            openRequests: open.data ?? [],
            approvedRequests: approved.data ?? [],
            joinRequests: joins.data ?? [],
            memberRoles: currentProject?.memberRoles ?? {},
            threshold: currentProject?.directorApprovalThreshold ?? DEFAULT_APPROVAL_THRESHOLD,
            usdRate: approvalUsdRate(currentProject)
          })
        : {},
    [role, uid, open.data, approved.data, joins.data, currentProject]
  )

  const taskQueries = [open, approved, joins]
  const failedTaskQueries = taskQueries.filter((q) => q.isError && !q.data)
  const retryTasks = () => failedTaskQueries.forEach((q) => q.refetch())

  const loading =
    projectsLoading ||
    !appUser ||
    mine.isLoading ||
    open.isLoading ||
    approved.isLoading ||
    joins.isLoading

  const navigate = useNavigate()
  const { hash } = useLocation()
  useEffect(() => {
    if (!loading && hash === `#${MY_REQUESTS_ANCHOR}`) {
      document.getElementById(MY_REQUESTS_ANCHOR)?.scrollIntoView?.()
    }
  }, [loading, hash])

  if (loading) {
    return (
      <Layout>
        <HomeSkeleton />
      </Layout>
    )
  }

  const name = appUser.displayName || appUser.name
  const missing = missingPaymentInfo(appUser)

  return (
    <Layout>
      {/* Below lg one column (aside first); from lg the list takes 2/3 and the aside sticks on the right. */}
      <div className="mx-auto flex max-w-4xl flex-col gap-10 lg:grid lg:max-w-6xl lg:grid-cols-3 lg:items-start">
        <aside className="flex min-w-0 flex-col gap-8 lg:sticky lg:top-20 lg:order-2 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
          <div>
            <h1 className="finance-page-title break-words">
              {name ? t('home.greeting', { name }) : t('home.greetingNoName')}
            </h1>
            {currentProject && (
              <p className="mt-1.5 text-sm text-finance-muted">{currentProject.name}</p>
            )}
            {canCreate && (
              <div className="mt-4">
                <Button fullWidth onClick={() => navigate('/request/new')}>
                  {t('myRequests.newRequest')}
                </Button>
              </div>
            )}
          </div>
          {missing.length > 0 && (
            <div role="note" className="border-y border-finance-border py-3 lg:order-last">
              <p className="text-sm text-finance-text">
                {t('home.missingInfo', {
                  items: missing.map((item) => t(`onboarding.steps.${item}`)).join(' · ')
                })}
              </p>
              <TextLink to="/profile" className="mt-1.5">
                {t('home.missingInfoAction')}
              </TextLink>
            </div>
          )}
          {currentProject && showTasks && <StageDoneNotice />}
          {currentProject && showTasks && (
            <Tasks
              counts={counts}
              failed={failedTaskQueries.length > 0}
              onRetry={retryTasks}
              retrying={failedTaskQueries.some((q) => q.isFetching)}
            />
          )}
          {currentProject && can(role, 'project.viewDashboard') && (
            <Budget totalBudget={currentProject.budgetConfig?.totalBudget || 0} />
          )}
        </aside>
        {currentProject && (
          <div className="min-w-0 lg:order-1 lg:col-span-2">
            <Section id={MY_REQUESTS_ANCHOR} title={t('home.mineTitle')}>
              {(mine.data?.length ?? 0) > 0 && <Totals requests={mine.data ?? []} />}
              <MyRequestsList />
            </Section>
          </div>
        )}
      </div>
    </Layout>
  )
}
