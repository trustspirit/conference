import { Fragment } from 'react'
import { Skeleton } from 'trust-ui-react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import MastheadPlaceholder from './shell/MastheadPlaceholder'
import { SHELL_MAIN } from './shell/masthead'
import FinanceTable from './table/FinanceTable'
import { cn } from '../lib/cn'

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

function PageHeaderSkeleton() {
  return (
    <div className="mb-6">
      <h1 className="finance-page-title">
        <TextSkeleton w={6} />
      </h1>
    </div>
  )
}

/** Placeholder text: takes the line box real text would take in the same spot. */
export function TextSkeleton({ w = 6, className }: { w?: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('finance-text-skeleton', className)}>
      {'\u3000'.repeat(w)}
    </span>
  )
}

/** StatusBadge's box. */
export function BadgeSkeleton() {
  return (
    <TextSkeleton
      w={3}
      className="inline-flex rounded border border-transparent px-2 py-0.5 text-xs font-semibold"
    />
  )
}

/** A small button or select. */
export function ControlSkeleton({
  width = 72,
  className
}: {
  width?: number | string
  className?: string
}) {
  return (
    <Skeleton width={width} height="var(--tui-control-sm)" shape="rect" className={className} />
  )
}

/** UserIdentity's two lines. */
export function IdentitySkeleton() {
  return (
    <div className="min-w-0">
      <TextSkeleton w={4} className="block w-fit text-sm font-medium" />
      <TextSkeleton w={10} className="block w-fit text-xs" />
    </div>
  )
}

/** ReceiptThumb's box. */
export function ThumbSkeleton() {
  return <Skeleton width={44} height={44} shape="rect" />
}

type Breakpoint = 'sm' | 'md' | 'lg'
const TABLE_FROM: Record<Breakpoint, string> = {
  sm: 'hidden sm:block',
  md: 'hidden md:block',
  lg: 'hidden lg:block'
}
const CARDS_UNTIL: Record<Breakpoint, string> = {
  sm: 'sm:hidden',
  md: 'md:hidden',
  lg: 'lg:hidden'
}

type Column =
  | string
  | { label: React.ReactNode; align?: 'left' | 'center' | 'right'; className?: string }

/**
 * The page's real table header over placeholder rows, and its cards below `from`
 * ('always' for a table at every width).
 * `cells` holds one placeholder per column shaped like that column's tallest content.
 */
export function TableSkeleton({
  columns,
  cells,
  rows = 6,
  from = 'sm',
  variant,
  wrapperClassName,
  card = <CardSkeleton />,
  cardCount = Math.min(rows, 4),
  cardsClassName = 'space-y-3'
}: {
  columns: Column[]
  cells?: React.ReactNode[]
  rows?: number
  from?: Breakpoint | 'always'
  variant?: 'panel' | 'plain'
  wrapperClassName?: string
  card?: React.ReactNode
  cardCount?: number
  cardsClassName?: string
}) {
  const cols = columns.map((c) => (typeof c === 'string' ? { label: c } : c))
  const table = (
    <FinanceTable variant={variant} wrapperClassName={wrapperClassName}>
      <FinanceTable.Head>
        <tr>
          {cols.map((c, i) => (
            <FinanceTable.Th key={i} align={c.align} className={c.className}>
              {c.label}
            </FinanceTable.Th>
          ))}
        </tr>
      </FinanceTable.Head>
      <FinanceTable.Body>
        {Array.from({ length: rows }, (_, r) => (
          <FinanceTable.Row key={r} hover={false}>
            {cols.map((c, i) => (
              <FinanceTable.Td key={i} align={c.align}>
                {cells ? cells[i] : <TextSkeleton w={i === 0 ? 6 : 4} />}
              </FinanceTable.Td>
            ))}
          </FinanceTable.Row>
        ))}
      </FinanceTable.Body>
    </FinanceTable>
  )
  if (from === 'always') return <Busy>{table}</Busy>
  return (
    <Busy>
      <div className={TABLE_FROM[from]}>{table}</div>
      <div className={cn(CARDS_UNTIL[from], cardsClassName)}>
        {Array.from({ length: cardCount }, (_, i) => (
          <Fragment key={i}>{card}</Fragment>
        ))}
      </div>
    </Busy>
  )
}

/** Generic two-line card; pages with richer cards pass their own to TableSkeleton. */
export function CardSkeleton() {
  return (
    <div className="finance-panel rounded-lg p-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <TextSkeleton w={6} />
        <BadgeSkeleton />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <TextSkeleton w={8} />
        <TextSkeleton w={5} />
      </div>
    </div>
  )
}

export function CardListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <Busy className="space-y-3">
      {Array.from({ length: count }, (_, i) => (
        <CardSkeleton key={i} />
      ))}
    </Busy>
  )
}

/** StatCard's box; `withSub` marks the cards that carry a sub line. */
export function StatGridSkeleton({
  count = 4,
  withSub = []
}: {
  count?: number
  withSub?: number[]
}) {
  return (
    <div className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="finance-panel overflow-hidden rounded-lg p-4">
          <TextSkeleton w={5} className="mb-1 block w-fit text-xs" />
          <TextSkeleton w={7} className="block w-fit text-lg font-bold" />
          {withSub.includes(i) && <TextSkeleton w={12} className="mt-0.5 block w-fit text-xs" />}
          <div className="mt-3 h-0.5 w-full bg-finance-border-soft" />
        </div>
      ))}
    </div>
  )
}

export function FormSkeleton({ fields = 6, columns = 1 }: { fields?: number; columns?: 1 | 2 }) {
  return (
    <Busy className="finance-panel rounded-lg p-4 sm:p-6">
      <Skeleton width={200} height={24} shape="rect" />
      <div className={cn('mt-6 grid gap-5', columns === 2 && 'sm:grid-cols-2')}>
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

export function MyRequestsSkeleton() {
  const { t } = useTranslation()
  return (
    <TableSkeleton
      from="lg"
      variant="plain"
      wrapperClassName="border-y border-finance-border"
      columns={[
        t('field.date'),
        t('home.purpose'),
        { label: t('field.totalAmount'), align: 'right' },
        { label: t('status.label'), align: 'center' },
        '',
        ''
      ]}
      cells={[
        <TextSkeleton key="date" w={5} />,
        <span key="purpose" className="block">
          <TextSkeleton w={10} className="block w-fit font-medium" />
          <TextSkeleton w={7} className="block w-fit text-xs" />
        </span>,
        <TextSkeleton key="amount" w={5} />,
        <BadgeSkeleton key="status" />,
        <ControlSkeleton key="action" className="mx-auto" />,
        null
      ]}
      card={
        <div className="finance-panel rounded-lg p-4">
          <div className="mb-2 flex items-start justify-between gap-2 text-sm">
            <TextSkeleton w={8} />
            <BadgeSkeleton />
          </div>
          <div className="text-sm">
            <TextSkeleton w={12} />
          </div>
          <div className="mb-1 text-sm">
            <TextSkeleton w={4} />
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <TextSkeleton w={3} />
            <TextSkeleton w={5} />
          </div>
        </div>
      }
    />
  )
}

function TaskRowSkeleton() {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <span className="min-w-0">
        <TextSkeleton w={5} className="block w-fit text-sm font-semibold" />
        <TextSkeleton w={10} className="mt-0.5 block w-fit text-xs" />
      </span>
      <TextSkeleton w={1} className="shrink-0 pr-1 text-3xl font-semibold" />
    </div>
  )
}

/** Mirrors HomePage's layout box for box. */
export function HomeSkeleton() {
  return (
    <Busy className="mx-auto flex max-w-4xl flex-col gap-10 lg:grid lg:max-w-6xl lg:grid-cols-3 lg:items-start">
      <div data-testid="home-skeleton" className="flex min-w-0 flex-col gap-8 lg:order-2">
        <div>
          <h1 className="finance-page-title">
            <TextSkeleton w={7} />
          </h1>
          <p className="mt-1.5 text-sm">
            <TextSkeleton w={8} />
          </p>
          <Skeleton className="mt-4" width="100%" height="var(--tui-control-md)" shape="rect" />
        </div>
        <div>
          <h2 className="mb-3 text-base font-semibold">
            <TextSkeleton w={5} />
          </h2>
          <div className="divide-y divide-finance-border border-y border-finance-border">
            <TaskRowSkeleton />
            <TaskRowSkeleton />
          </div>
        </div>
      </div>
      <div className="min-w-0 lg:order-1 lg:col-span-2">
        <h2 className="mb-3 text-base font-semibold">
          <TextSkeleton w={4} />
        </h2>
        <div className="mb-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-finance-border py-4 lg:grid-cols-5">
          <div className="col-span-2 border-b border-finance-border-soft pb-4 lg:col-span-1 lg:border-0 lg:pb-0">
            <TextSkeleton w={4} className="block w-fit text-xs" />
            <TextSkeleton w={6} className="mt-1 block w-fit text-3xl font-semibold lg:text-lg" />
            <TextSkeleton w={2} className="mt-0.5 block w-fit text-xs" />
          </div>
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i}>
              <TextSkeleton w={4} className="block w-fit text-xs" />
              <TextSkeleton w={5} className="mt-1 block w-fit text-lg font-semibold" />
              {i < 3 && <TextSkeleton w={2} className="mt-0.5 block w-fit text-xs" />}
            </div>
          ))}
        </div>
        <Skeleton width="100%" height="var(--tui-control-sm)" shape="rect" className="mb-6" />
        <MyRequestsSkeleton />
      </div>
    </Busy>
  )
}

const ENTRY_PATHS = ['/login', '/awaiting-assignment', '/no-projects', '/welcome']

function RouteBodySkeleton({ pathname }: { pathname: string }) {
  if (pathname === '/') return <HomeSkeleton />
  if (pathname === '/settings') return <FormSkeleton fields={7} />
  if (pathname === '/settings/guide' || pathname === '/guide')
    return (
      <>
        <PageHeaderSkeleton />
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
        <PageHeaderSkeleton />
        <StatGridSkeleton withSub={[2]} />
      </>
    )
  return (
    <>
      <PageHeaderSkeleton />
      <TableSkeleton
        columns={Array.from({ length: 5 }, () => ({ label: <TextSkeleton w={3} /> }))}
      />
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
    <div className="flow-root min-h-screen finance-app-bg">
      <MastheadPlaceholder />
      <main className={SHELL_MAIN}>
        <RouteBodySkeleton pathname={pathname} />
      </main>
    </div>
  )
}
