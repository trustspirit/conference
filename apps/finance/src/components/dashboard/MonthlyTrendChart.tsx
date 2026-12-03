import { useMemo, useState } from 'react'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts'
import { useTranslation } from 'react-i18next'
import { SegmentedControl } from 'trust-ui-react'
import {
  CHART_AREA_FILL_OPACITY,
  CHART_GRID_STROKE,
  CHART_TICK,
  CHART_TOOLTIP_STYLE,
  formatCompactAmount
} from './chartTheme'
import { krw } from './moneyFormat'

type TrendMode = 'monthly' | 'daily'

interface Props {
  monthlyTrend?: Record<string, number>
  monthlyCount?: Record<string, number>
  dailyTrend?: Record<string, number>
  dailyCount?: Record<string, number>
}

export default function MonthlyTrendChart({
  monthlyTrend,
  monthlyCount,
  dailyTrend,
  dailyCount
}: Props) {
  const { t, i18n } = useTranslation()
  const [mode, setMode] = useState<TrendMode>('daily')

  const monthlyData = useMemo(() => {
    const now = new Date()
    const months: { key: string; label: string; count: number; amount: number }[] = []

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const label = d.toLocaleDateString(i18n.language, { month: 'short' })
      months.push({ key, label, count: 0, amount: 0 })
    }

    if (monthlyTrend && monthlyCount) {
      months.forEach((m) => {
        m.amount = monthlyTrend[m.key] || 0
        m.count = monthlyCount[m.key] || 0
      })
    }

    return months
  }, [monthlyTrend, monthlyCount, i18n.language])

  const dailyData = useMemo(() => {
    const now = new Date()
    const days: { key: string; label: string; count: number; amount: number }[] = []

    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const label = `${d.getMonth() + 1}/${d.getDate()}`
      days.push({ key, label, count: 0, amount: 0 })
    }

    if (dailyTrend && dailyCount) {
      days.forEach((d) => {
        d.amount = dailyTrend[d.key] || 0
        d.count = dailyCount[d.key] || 0
      })
    }

    return days
  }, [dailyTrend, dailyCount])

  const data = mode === 'monthly' ? monthlyData : dailyData
  const hasData = data.some((d) => d.count > 0)

  return (
    <>
      <div className="mb-2 flex justify-end">
        <SegmentedControl<TrendMode>
          size="sm"
          aria-label={t('dashboard.requestTrend')}
          value={mode}
          onChange={setMode}
          options={[
            { value: 'daily', label: t('dashboard.dailyTrend') },
            { value: 'monthly', label: t('dashboard.monthlyTrend') }
          ]}
        />
      </div>
      {hasData ? (
        <>
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
              <AreaChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: -8 }}>
                <CartesianGrid vertical={false} stroke={CHART_GRID_STROKE} />
                <XAxis
                  dataKey="label"
                  tick={CHART_TICK}
                  axisLine={false}
                  tickLine={false}
                  interval={mode === 'daily' ? 1 : 0}
                  angle={mode === 'daily' ? -45 : 0}
                  textAnchor={mode === 'daily' ? 'end' : 'middle'}
                  height={mode === 'daily' ? 45 : 30}
                />
                <YAxis
                  yAxisId="left"
                  tick={CHART_TICK}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  width={36}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={CHART_TICK}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                  tickFormatter={(v: number) => formatCompactAmount(v, i18n.language)}
                />
                <Tooltip
                  {...CHART_TOOLTIP_STYLE}
                  cursor={{ stroke: 'var(--finance-border)' }}
                  formatter={(value, name) => {
                    const v = Number(value) || 0
                    if (name === 'count')
                      return [t('form.itemCount', { count: v }), t('dashboard.requestCount')]
                    return [krw(v), t('dashboard.requestAmount')]
                  }}
                />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="count"
                  name="count"
                  stroke="var(--finance-primary)"
                  fill="var(--finance-primary)"
                  fillOpacity={CHART_AREA_FILL_OPACITY}
                  strokeWidth={1.75}
                />
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="amount"
                  name="amount"
                  stroke="var(--finance-accent)"
                  fill="none"
                  strokeWidth={1.75}
                  strokeDasharray="4 3"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex justify-center gap-4 text-xs text-finance-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-3 bg-finance-primary" />
              {t('dashboard.requestCount')}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-0 w-3 border-t-2 border-dashed border-finance-accent" />
              {t('dashboard.requestAmount')}
            </span>
          </div>
        </>
      ) : (
        <div className="flex h-[250px] items-center justify-center text-sm text-finance-muted">
          {t('common.noData')}
        </div>
      )}
    </>
  )
}
