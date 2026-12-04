import { useEffect, useId, useMemo } from 'react'
import { Link, useLocation } from 'react-router-dom'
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
import PageHeader from '../components/PageHeader'
import TextLink from '../components/TextLink'
import MyRequestsList from '../components/myRequests/MyRequestsList'
import { HomeSkeleton } from '../components/skeletons'
import { can } from '../lib/permissions'
import { DEFAULT_APPROVAL_THRESHOLD } from '../lib/roles'
import { isProjectClosed } from '../lib/projectClosed'
import { missingPaymentInfo } from '../lib/onboarding'
import { formatAmount } from '../lib/currency'
import {
  MY_REQUESTS_ANCHOR,
  homeTaskCounts,
  myRequestTotals,
  type AmountTotal,
  type HomeTask
} from '../lib/homeSummary'
import type { PaymentRequest, RequestStatus } from '../types'

const OPEN_STATUSES: readonly RequestStatus[] = ['pending', 'reviewed']

const TASK_LINKS: Record<HomeTask, string> = {
  review: '/admin/requests?status=pending',
  approve: '/admin/requests?status=reviewed',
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
    <section id={anchor} aria-labelledby={id} className="scroll-mt-20">
      <h2 id={id} className="mb-3 text-base font-semibold text-finance-text">
        {title}
      </h2>
      {children}
    </section>
  )
}

function Tasks({ counts }: { counts: Partial<Record<HomeTask, number>> }) {
  const { t } = useTranslation()
  const tasks = TASK_ORDER.filter((task) => counts[task] !== undefined)
  const anything = tasks.some((task) => (counts[task] ?? 0) > 0)
  return (
    <Section title={t('home.tasksTitle')}>
      {anything ? (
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
                    className={`shrink-0 pr-1 text-3xl font-semibold tabular-nums ${
                      n > 0 ? 'text-finance-primary' : 'text-finance-muted'
                    }`}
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
          <dd className="mt-0.5 text-xs tabular-nums text-finance-muted">{count}</dd>
        </>
      )}
    </div>
  )
}

function Totals({ requests }: { requests: PaymentRequest[] }) {
  const { t } = useTranslation()
  const totals = useMemo(() => myRequestTotals(requests), [requests])
  return (
    <div className="mb-6">
      <div
        data-testid="total-requested"
        className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-finance-border pt-4"
      >
        <span className="w-full text-xs text-finance-muted">{t('home.totalRequested')}</span>
        <span className="break-words text-3xl font-semibold tabular-nums text-finance-primary">
          {formatAmount(totals.total.krw, 'KRW')}
        </span>
        {totals.total.usd > 0 && (
          <span className="break-words text-xl font-semibold tabular-nums text-finance-primary">
            {formatAmount(totals.total.usd, 'USD')}
          </span>
        )}
        <span className="text-xs tabular-nums text-finance-muted">
          {t('home.count', { count: totals.total.count })}
        </span>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-finance-border py-4 sm:grid-cols-4">
        <Stage stage="inProgress" total={totals.inProgress} />
        <Stage stage="approved" total={totals.approved} />
        <Stage stage="settled" total={totals.settled} />
        <Stage stage="rejected" total={totals.rejected} countOnly />
      </dl>
    </div>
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
            <div aria-hidden="true" className="mt-3 h-1.5 w-full bg-finance-border-soft">
              <div
                className={`h-full ${barColor}`}
                style={{ width: `${Math.min(Math.max(usage.percent, 0), 100)}%` }}
              />
            </div>
            <p className="mt-2 text-xs tabular-nums text-finance-muted">
              {t('home.budgetTotal', { amount: formatAmount(totalBudget, 'KRW') })}
            </p>
          </>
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
  const showTasks = !closed && (needsOpen || canSettle || isConferenceAdmin)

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
            threshold: currentProject?.directorApprovalThreshold ?? DEFAULT_APPROVAL_THRESHOLD
          })
        : {},
    [role, uid, open.data, approved.data, joins.data, currentProject]
  )

  const loading =
    projectsLoading ||
    !appUser ||
    mine.isLoading ||
    open.isLoading ||
    approved.isLoading ||
    joins.isLoading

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
      <div className="mx-auto max-w-4xl">
        <PageHeader
          title={name ? t('home.greeting', { name }) : t('home.greetingNoName')}
          description={currentProject?.name}
          action={canCreate ? { label: t('myRequests.newRequest'), to: '/request/new' } : undefined}
        />
        {missing.length > 0 && (
          <div role="note" className="mb-8 border-y border-finance-border py-3">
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
        {currentProject && (
          <div className="space-y-10">
            {showTasks && <Tasks counts={counts} />}
            {can(role, 'project.viewDashboard') && (
              <Budget totalBudget={currentProject.budgetConfig?.totalBudget || 0} />
            )}
            {/* Last: the list scrolls on without end. */}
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
