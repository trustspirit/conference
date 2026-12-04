import { Skeleton } from 'trust-ui-react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'

// Each skeleton must occupy the same box as the UI it replaces, or the page shifts on load.

function Busy({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const { t } = useTranslation()
  return (
    <div aria-busy="true" aria-live="polite" className={className}>
      <span className="sr-only">{t('common.loading')}</span>
      {children}
    </div>
  )
}

export function PageHeaderSkeleton({ withAction = true }: { withAction?: boolean }) {
  return (
    <div className="mb-6 flex items-center justify-between gap-3">
      <Skeleton width={160} height={28} shape="rect" />
      {withAction && <Skeleton width={112} height={36} shape="rect" />}
    </div>
  )
}

export function TableSkeleton({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <Busy>
      <div className="finance-panel hidden overflow-hidden rounded-lg sm:block">
        <div className="flex gap-4 border-b border-finance-border bg-finance-surface px-4 py-3">
          {Array.from({ length: columns }, (_, i) => (
            <Skeleton key={i} height={14} width={i === 0 ? '18%' : '12%'} />
          ))}
        </div>
        {Array.from({ length: rows }, (_, r) => (
          <div
            key={r}
            className="flex h-[49px] items-center gap-4 border-b border-finance-border-soft px-4 last:border-b-0"
          >
            {Array.from({ length: columns }, (_, i) => (
              <Skeleton key={i} height={14} width={i === 0 ? '18%' : '12%'} />
            ))}
          </div>
        ))}
      </div>
      <div className="sm:hidden">
        <CardListSkeleton count={Math.min(rows, 4)} />
      </div>
    </Busy>
  )
}

export function CardListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="finance-panel rounded-lg p-4">
          <div className="flex items-center justify-between">
            <Skeleton width={80} height={16} />
            <Skeleton width={48} height={20} shape="rect" />
          </div>
          <div className="mt-3 flex items-center justify-between">
            <Skeleton width={110} height={14} />
            <Skeleton width={90} height={16} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function StatGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="finance-panel rounded-lg p-4">
          <Skeleton width={72} height={12} />
          <Skeleton className="mt-2" width="70%" height={22} />
        </div>
      ))}
    </div>
  )
}

export function FormSkeleton({ fields = 6, columns = 1 }: { fields?: number; columns?: 1 | 2 }) {
  return (
    <Busy className="finance-panel rounded-lg p-4 sm:p-6">
      <Skeleton width={200} height={24} shape="rect" />
      <div className={`mt-6 grid gap-5 ${columns === 2 ? 'sm:grid-cols-2' : ''}`}>
        {Array.from({ length: fields }, (_, i) => (
          <div key={i}>
            <Skeleton width={80} height={12} />
            <Skeleton className="mt-2" width="100%" height="var(--tui-control-md)" shape="rect" />
          </div>
        ))}
      </div>
    </Busy>
  )
}

export function DetailSkeleton() {
  return (
    <Busy className="finance-panel rounded-lg p-4 sm:p-6">
      <Skeleton width={72} height={14} />
      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <Skeleton width={120} height={14} />
          <Skeleton className="mt-2" width={140} height={30} shape="rect" />
        </div>
        <Skeleton width={160} height={30} shape="rect" />
      </div>
      <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i}>
            <Skeleton width={48} height={12} />
            <Skeleton className="mt-1.5" width="70%" height={16} />
          </div>
        ))}
      </div>
      <div className="mt-6 space-y-2">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} width="100%" height={36} shape="rect" />
        ))}
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 2 }, (_, i) => (
          <Skeleton key={i} width="100%" height={160} shape="rect" />
        ))}
      </div>
    </Busy>
  )
}

export function HomeSkeleton() {
  return (
    <div className="mx-auto max-w-4xl" data-testid="home-skeleton">
      <Busy>
        <PageHeaderSkeleton />
        <div className="space-y-10">
          <div>
            <Skeleton width={120} height={20} />
            <div className="mt-3 divide-y divide-finance-border border-y border-finance-border">
              {Array.from({ length: 2 }, (_, i) => (
                <div key={i} className="flex items-center justify-between gap-4 py-4">
                  <div>
                    <Skeleton width={80} height={16} />
                    <Skeleton className="mt-1.5" width={160} height={12} />
                  </div>
                  <Skeleton width={32} height={30} shape="rect" />
                </div>
              ))}
            </div>
          </div>
          <div>
            <Skeleton width={80} height={20} />
            <div className="mt-3 border-t border-finance-border pt-4">
              <Skeleton width={180} height={34} shape="rect" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-finance-border py-4 sm:grid-cols-4">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i}>
                  <Skeleton width={56} height={12} />
                  <Skeleton className="mt-1.5" width="80%" height={22} />
                  <Skeleton className="mt-1" width={32} height={12} />
                </div>
              ))}
            </div>
            <div className="mt-6">
              <Skeleton width={240} height={32} shape="rect" className="mb-6" />
              <TableSkeleton rows={4} columns={6} />
            </div>
          </div>
        </div>
      </Busy>
    </div>
  )
}

const ENTRY_PATHS = ['/login', '/awaiting-assignment', '/no-projects', '/welcome']

function RouteBodySkeleton({ pathname }: { pathname: string }) {
  if (pathname === '/') return <HomeSkeleton />
  if (pathname === '/settings') return <FormSkeleton fields={7} />
  if (pathname === '/settings/guide' || pathname === '/guide')
    return (
      <>
        <PageHeaderSkeleton withAction={false} />
        <FormSkeleton fields={6} />
      </>
    )
  if (
    pathname === '/profile' ||
    pathname === '/request/new' ||
    pathname.startsWith('/request/resubmit/')
  )
    return <FormSkeleton fields={8} columns={2} />
  if (/^\/request\/[^/]+$/.test(pathname) || /^\/admin\/settlement\/(?!new$)[^/]+$/.test(pathname))
    return <DetailSkeleton />
  if (pathname === '/admin/dashboard')
    return (
      <>
        <PageHeaderSkeleton withAction={false} />
        <StatGridSkeleton />
      </>
    )
  return (
    <>
      <PageHeaderSkeleton />
      <TableSkeleton />
    </>
  )
}

/** Shell-level placeholder shown before a route's own data loads, shaped like that route. */
export function PageSkeleton() {
  const { pathname } = useLocation()
  if (ENTRY_PATHS.includes(pathname)) {
    return (
      <div className="finance-app-bg min-h-dvh">
        <div className="finance-masthead h-64 sm:h-80" />
      </div>
    )
  }
  return (
    <div className="min-h-screen finance-app-bg">
      {/* Fixed like the real nav: iOS Safari tints its status bar only from a
          fixed top bar, and blurs the page under it otherwise. */}
      <div className="finance-masthead fixed inset-x-0 top-0 z-40 h-14 print:hidden" />
      <div aria-hidden="true" className="h-14 print:hidden" />
      <div className="mx-auto max-w-6xl px-3 pb-24 pt-4 sm:px-4 sm:pt-6">
        <RouteBodySkeleton pathname={pathname} />
      </div>
    </div>
  )
}
