import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts'
import { useTranslation } from 'react-i18next'
import {
  CHART_GRID_STROKE,
  CHART_LEGEND_STYLE,
  CHART_TICK,
  CHART_TOOLTIP_STYLE,
  formatCompactAmount
} from './chartTheme'
import { krw } from './moneyFormat'

interface Props {
  byCommittee: Record<string, { count: number; amount: number; approvedAmount: number }>
}

export default function CommitteeBarChart({ byCommittee }: Props) {
  const { t, i18n } = useTranslation()

  const data = Object.entries(byCommittee).map(([key, d]) => ({
    name: t(`committee.${key}`, key),
    total: d.amount,
    approved: d.approvedAmount
  }))

  if (data.length === 0) {
    return (
      <div className="flex h-[250px] items-center justify-center text-sm text-finance-muted">
        {t('common.noData')}
      </div>
    )
  }

  return (
    <div className="h-[290px]">
      <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
        <BarChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: -8 }} barGap={2}>
          <CartesianGrid vertical={false} stroke={CHART_GRID_STROKE} />
          <XAxis dataKey="name" tick={CHART_TICK} axisLine={false} tickLine={false} />
          <YAxis
            tick={CHART_TICK}
            axisLine={false}
            tickLine={false}
            width={48}
            tickFormatter={(v: number) => formatCompactAmount(v, i18n.language)}
          />
          <Tooltip formatter={(v) => krw(v)} {...CHART_TOOLTIP_STYLE} />
          <Legend wrapperStyle={CHART_LEGEND_STYLE} iconType="square" iconSize={10} />
          <Bar
            dataKey="total"
            name={t('dashboard.amount')}
            fill="var(--finance-chart-muted)"
            maxBarSize={40}
          />
          <Bar
            dataKey="approved"
            name={t('dashboard.approvedAmount')}
            fill="var(--finance-primary)"
            maxBarSize={40}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
