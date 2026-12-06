import { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { SegmentedControl } from 'trust-ui-react'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip
} from 'recharts'
import {
  CHART_AREA_FILL_OPACITY,
  CHART_GRID_STROKE,
  CHART_TICK,
  CHART_TOOLTIP_STYLE,
  formatCompactAmount
} from './chartTheme'
import { krw } from './moneyFormat'
import { cn } from '../../lib/cn'
import { budgetBucket } from '../../lib/budgetUsage'
import type { RequestStatus } from '../../types'

interface Props {
  totalBudget: number
  approvedAmount: number
  /** Money still in flight: pending + reviewed (not yet approved). */
  pendingAmount: number
  /** Per-request data for the over-time chart. Omit to hide the chart toggle. */
  requests?: GaugeRequest[]
}

/**
 * The single definition of "remaining budget" used by the figure, its colour
 * and its percentage, so the three can never disagree again.
 */
function computeRemaining(
  totalBudget: number,
  approvedAmount: number,
  pendingAmount: number
): number {
  // TODO(you): decide what "남은 예산" means for this org — see the note in chat.
  return totalBudget - approvedAmount - pendingAmount
}

type GaugeView = 'bar' | 'chart'
type GaugeRequest = { date: string; totalAmount: number; status: RequestStatus }

function Figure({
  swatch,
  label,
  value,
  valueClassName,
  percent
}: {
  swatch: string
  label: string
  value: string
  valueClassName: string
  percent?: number
}) {
  return (
    <div className="flex min-w-0 items-start gap-2">
      <span
        className={cn('mt-1 h-2 w-2 shrink-0 rounded-sm sm:mt-1.5 sm:h-2.5 sm:w-2.5', swatch)}
      />
      <div className="flex min-w-0 flex-1 items-baseline justify-between gap-3 sm:block">
        <p className="text-xs text-finance-muted">{label}</p>
        <p className="shrink-0 text-right sm:text-left">
          <span
            className={cn('text-xs font-bold tabular-nums sm:block sm:text-sm', valueClassName)}
          >
            {value}
          </span>
          {percent !== undefined && (
            <span className="ml-1.5 text-xs text-finance-muted sm:ml-0 sm:block">{percent}%</span>
          )}
        </p>
      </div>
    </div>
  )
}

export default function BudgetGauge({
  totalBudget,
  approvedAmount,
  pendingAmount,
  requests
}: Props) {
  const { t, i18n } = useTranslation()
  const [view, setView] = useState<GaugeView>('bar')

  const remaining = computeRemaining(totalBudget, approvedAmount, pendingAmount)
  const remainingPercent =
    totalBudget > 0 ? Math.max(0, Math.round((remaining / totalBudget) * 100)) : 0
  const usagePercent = totalBudget > 0 ? Math.round((approvedAmount / totalBudget) * 100) : 0
  const pendingPercent = totalBudget > 0 ? Math.round((pendingAmount / totalBudget) * 100) : 0
  const combinedPercent =
    totalBudget > 0 ? Math.round(((approvedAmount + pendingAmount) / totalBudget) * 100) : 0
  const overBudget = approvedAmount + pendingAmount > totalBudget
  const usedTone = overBudget ? 'text-finance-danger' : 'text-finance-primary'
  const usedSwatch = overBudget ? 'bg-finance-danger' : 'bg-finance-primary'

  if (totalBudget === 0) {
    return (
      <section className="finance-panel rounded-lg p-4 sm:p-6">
        <h3 className="mb-4 text-sm font-semibold text-finance-primary">
          {t('dashboard.budgetOverview')}
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-finance-muted">{t('dashboard.totalBudget')}</p>
            <p className="text-lg font-bold text-finance-muted">{t('dashboard.notSet')}</p>
          </div>
          <div>
            <p className="text-xs text-finance-muted">{t('dashboard.used')}</p>
            <p className="text-lg font-bold tabular-nums text-finance-primary">
              {krw(approvedAmount)}
            </p>
          </div>
          <div>
            <p className="text-xs text-finance-muted">{t('dashboard.pendingAmount')}</p>
            <p className="text-lg font-bold tabular-nums text-finance-neutral">
              {krw(pendingAmount)}
            </p>
          </div>
        </div>
      </section>
    )
  }

  const showChart = view === 'chart' && !!requests

  return (
    <section className="finance-panel rounded-lg p-4 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-finance-primary">
          {t('dashboard.budgetOverview')}
        </h3>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-finance-muted">
            {t('dashboard.totalBudget')}{' '}
            <span className="font-bold tabular-nums text-finance-text">{krw(totalBudget)}</span>
          </span>
          {requests && (
            <SegmentedControl<GaugeView>
              size="sm"
              aria-label={t('dashboard.budgetOverview')}
              value={view}
              onChange={setView}
              options={[
                { value: 'bar', label: t('dashboard.budgetView.bar') },
                { value: 'chart', label: t('dashboard.budgetView.trend') }
              ]}
            />
          )}
        </div>
      </div>

      {showChart ? (
        <BudgetTimeChart
          totalBudget={totalBudget}
          requests={requests}
          formatAxis={(v) => formatCompactAmount(v, i18n.language)}
          usagePercent={usagePercent}
        />
      ) : (
        <div className="mb-4">
          <div className="flex h-4 w-full overflow-hidden rounded-sm bg-finance-muted-surface">
            {usagePercent > 0 && (
              <div
                className={cn('h-full', usedSwatch)}
                style={{ width: `${Math.min(usagePercent, 100)}%` }}
              />
            )}
            {pendingPercent > 0 && (
              <div
                className="h-full bg-finance-neutral"
                style={{
                  width: `${Math.min(pendingPercent, 100 - Math.min(usagePercent, 100))}%`
                }}
              />
            )}
          </div>
          <div className="mt-1 flex justify-between text-xs">
            <span className={cn('font-medium', usedTone)}>{combinedPercent}%</span>
            <span className="text-finance-muted">100%</span>
          </div>
        </div>
      )}

      <div className={cn('grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-4', showChart && 'mt-3')}>
        <Figure
          swatch={usedSwatch}
          label={t('dashboard.used')}
          value={krw(approvedAmount)}
          valueClassName={usedTone}
          percent={usagePercent}
        />
        <Figure
          swatch="bg-finance-neutral"
          label={t('dashboard.pendingAmount')}
          value={krw(pendingAmount)}
          valueClassName="text-finance-body"
          percent={pendingPercent}
        />
        <Figure
          swatch="bg-finance-muted-surface border border-finance-border"
          label={t('dashboard.remaining')}
          value={`${remaining < 0 ? '-' : ''}${krw(Math.abs(remaining))}`}
          valueClassName={remaining <= 0 ? 'text-finance-danger' : 'text-finance-accent'}
          percent={remainingPercent}
        />
      </div>
    </section>
  )
}

const ZOOM_THRESHOLD = 0.2

function buildCumulativeSeries(requests: GaugeRequest[]) {
  const byDate: Record<string, { used: number; pending: number }> = {}
  for (const r of requests) {
    const bucket = budgetBucket(r.status)
    if (!bucket) continue
    byDate[r.date] ??= { used: 0, pending: 0 }
    if (bucket === 'spent') byDate[r.date].used += r.totalAmount
    else byDate[r.date].pending += r.totalAmount
  }
  const dates = Object.keys(byDate).sort()
  if (dates.length === 0) return []

  const series = [{ date: dates[0], label: '0', used: 0, combined: 0 }]
  let used = 0
  let pending = 0
  for (const date of dates) {
    used += byDate[date].used
    pending += byDate[date].pending
    series.push({ date, label: date.slice(5), used, combined: used + pending })
  }
  return series
}

function BudgetTimeChart({
  totalBudget,
  requests,
  formatAxis,
  usagePercent
}: {
  totalBudget: number
  requests: GaugeRequest[]
  formatAxis: (v: number) => string
  usagePercent: number
}) {
  const { t } = useTranslation()
  const chartData = useMemo(() => buildCumulativeSeries(requests), [requests])

  if (chartData.length === 0) {
    return (
      <div className="flex h-[200px] items-center justify-center text-sm text-finance-muted">
        {t('common.noData')}
      </div>
    )
  }

  const last = chartData[chartData.length - 1]
  const maxData = Math.max(last.combined, last.used)
  const isZoomedIn = maxData > 0 && maxData < totalBudget * ZOOM_THRESHOLD
  const domain = isZoomedIn
    ? [0, Math.ceil(maxData * 3)]
    : [0, Math.ceil(Math.max(totalBudget, maxData) * 1.15)]
  const ticks = new Set([0])
  if (!isZoomedIn) ticks.add(totalBudget)
  if (last.used > 0) ticks.add(last.used)
  if (last.combined > 0 && last.combined !== last.used) ticks.add(last.combined)

  const tickColor = (value: number) => {
    if (value === last.used && last.used > 0) return 'var(--finance-primary)'
    if (value === last.combined && last.combined !== last.used) return 'var(--finance-neutral)'
    if (value === totalBudget) return 'var(--finance-neutral)'
    return 'var(--finance-placeholder)'
  }

  return (
    <div>
      <p className="mb-1 h-4 text-right text-xs text-finance-muted">
        {isZoomedIn &&
          `${t('dashboard.totalBudget')} ${krw(totalBudget)} (${t('dashboard.usage', { percent: usagePercent })})`}
      </p>
      <div className="h-[200px]">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
          <AreaChart data={chartData} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART_GRID_STROKE} />
            <XAxis dataKey="label" tick={CHART_TICK} axisLine={false} tickLine={false} />
            <YAxis
              domain={domain}
              ticks={[...ticks].sort((a, b) => a - b)}
              width={52}
              tick={({
                x,
                y,
                payload
              }: {
                x: string | number
                y: string | number
                payload: { value: number }
              }) => (
                <text
                  x={x}
                  y={y}
                  dy={4}
                  textAnchor="end"
                  fontSize={11}
                  fill={tickColor(payload.value)}
                  fontWeight={payload.value === totalBudget ? 600 : 400}
                >
                  {formatAxis(payload.value)}
                </text>
              )}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              {...CHART_TOOLTIP_STYLE}
              cursor={{ stroke: 'var(--finance-border)' }}
              formatter={(v, name) =>
                name === 'combined'
                  ? [krw(v), `${t('dashboard.used')} + ${t('dashboard.pendingAmount')}`]
                  : [krw(v), t('dashboard.used')]
              }
            />
            <Area
              type="monotone"
              dataKey="combined"
              name="combined"
              stroke="var(--finance-neutral)"
              strokeWidth={1.75}
              strokeDasharray="4 3"
              fill="none"
            />
            <Area
              type="monotone"
              dataKey="used"
              name="used"
              stroke="var(--finance-primary)"
              strokeWidth={1.75}
              fill="var(--finance-primary)"
              fillOpacity={CHART_AREA_FILL_OPACITY}
            />
            {!isZoomedIn && (
              <ReferenceLine
                y={totalBudget}
                stroke="var(--finance-placeholder)"
                strokeWidth={1}
                strokeDasharray="6 3"
                label={{
                  value: t('dashboard.totalBudget'),
                  position: 'insideTopLeft',
                  fontSize: 11,
                  fill: 'var(--finance-neutral)',
                  offset: 6
                }}
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
