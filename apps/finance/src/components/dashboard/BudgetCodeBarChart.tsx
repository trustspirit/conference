import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  Cell
} from 'recharts'
import { useTranslation } from 'react-i18next'
import { UNIQUE_BUDGET_CODES } from '../../constants/budgetCodes'
import {
  CHART_GRID_STROKE,
  CHART_LEGEND_STYLE,
  CHART_TICK,
  CHART_TOOLTIP_STYLE,
  formatCompactAmount
} from './chartTheme'
import { krw } from './moneyFormat'

interface Props {
  byBudgetCode: Record<number, { count: number; amount: number; approvedAmount: number }>
  budgetByCode: Record<number, number>
  hasBudget: boolean
}

export default function BudgetCodeBarChart({ byBudgetCode, budgetByCode, hasBudget }: Props) {
  const { t, i18n } = useTranslation()

  const data = UNIQUE_BUDGET_CODES.map((code) => {
    const d = byBudgetCode[code] || { count: 0, amount: 0, approvedAmount: 0 }
    const allocated = budgetByCode[code] || 0
    return {
      name: t(`budgetCode.${code}`),
      code,
      allocated,
      approved: d.approvedAmount,
      over: hasBudget && allocated > 0 && d.approvedAmount > allocated
    }
  }).filter((d) => d.approved > 0 || d.allocated > 0)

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
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid horizontal={false} stroke={CHART_GRID_STROKE} />
          <XAxis
            type="number"
            tick={CHART_TICK}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) => formatCompactAmount(v, i18n.language)}
          />
          <YAxis
            type="category"
            dataKey="name"
            tick={CHART_TICK}
            axisLine={false}
            tickLine={false}
            width={88}
          />
          <Tooltip formatter={(v) => krw(v)} {...CHART_TOOLTIP_STYLE} />
          <Legend wrapperStyle={CHART_LEGEND_STYLE} iconType="square" iconSize={10} />
          {hasBudget && (
            <Bar
              dataKey="allocated"
              name={t('dashboard.allocatedBudget')}
              fill="var(--finance-chart-muted)"
              maxBarSize={18}
            />
          )}
          <Bar
            dataKey="approved"
            name={t('dashboard.approvedAmount')}
            fill="var(--finance-primary)"
            maxBarSize={18}
          >
            {data.map((entry) => (
              <Cell
                key={entry.code}
                fill={entry.over ? 'var(--finance-danger)' : 'var(--finance-primary)'}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
