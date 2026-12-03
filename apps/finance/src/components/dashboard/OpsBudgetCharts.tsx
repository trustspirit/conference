import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell
} from 'recharts'
import Tabs from '../Tabs'
import { categoryColor, computeCategoryTotals } from './opsBudgetSelectors'
import {
  CHART_GRID_STROKE,
  CHART_LEGEND_STYLE,
  CHART_TICK,
  CHART_TOOLTIP_STYLE,
  formatCompactAmount
} from './chartTheme'
import { krw } from './moneyFormat'
import type { OpsBudgetCategory, OpsBudgetInclusion } from '../../types'

type ChartTab = 'usage' | 'composition'

/** Height of the chart panel for a typical project; the loading skeleton reserves it. */
export const OPS_BUDGET_CHART_PANEL_HEIGHT = 320
const MIN_PLOT_HEIGHT = 220

interface Props {
  categories: OpsBudgetCategory[]
  inclusions: OpsBudgetInclusion[]
  usdToKrwRate: number
}

function SrTable({
  caption,
  headers,
  rows
}: {
  caption: string
  headers: string[]
  rows: Array<{ key: string; cells: string[] }>
}) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {headers.map((h) => (
            <th key={h}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key}>
            {r.cells.map((c, i) => (
              <td key={i}>{c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function OpsBudgetCharts({ categories, inclusions, usdToKrwRate }: Props) {
  const { t, i18n } = useTranslation()
  const [tab, setTab] = useState<ChartTab>('usage')

  const totals = useMemo(
    () => computeCategoryTotals(categories, inclusions, usdToKrwRate),
    [categories, inclusions, usdToKrwRate]
  )

  if (categories.length === 0) {
    return (
      <div className="finance-panel-soft mt-6 rounded-lg px-5 py-8 text-sm text-finance-muted">
        {t('dashboard.opsBudget.chartsEmpty')}
      </div>
    )
  }

  // Capped so stale data can never draw past the allocation.
  const barData = categories.map((c) => {
    const included = Math.min(totals.byCategory[c.id].includedKrw, c.allocatedKrw)
    return { name: c.name, included, remaining: Math.max(0, c.allocatedKrw - included) }
  })

  const pieData = categories
    .map((c) => ({
      name: c.name,
      value: totals.byCategory[c.id].includedKrw,
      color: categoryColor(c)
    }))
    .filter((d) => d.value > 0)

  return (
    <section className="finance-panel mt-6 rounded-lg">
      <Tabs<ChartTab>
        tabs={[
          { key: 'usage', label: t('dashboard.opsBudget.chartsTabUsage') },
          { key: 'composition', label: t('dashboard.opsBudget.chartsTabComposition') }
        ]}
        active={tab}
        onChange={setTab}
      />

      <div className="p-4" style={{ minHeight: OPS_BUDGET_CHART_PANEL_HEIGHT - 45 }}>
        {tab === 'usage' && (
          <div
            role="img"
            aria-label={t('dashboard.opsBudget.usageChartAriaLabel', { count: barData.length })}
          >
            <h4 className="mb-2 text-sm font-semibold text-finance-primary">
              {t('dashboard.opsBudget.usageChartTitle')}
            </h4>
            <div style={{ height: Math.max(MIN_PLOT_HEIGHT, barData.length * 36) }}>
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                <BarChart
                  data={barData}
                  layout="vertical"
                  margin={{ top: 4, right: 8, bottom: 4, left: 0 }}
                  barCategoryGap="28%"
                >
                  <CartesianGrid horizontal={false} stroke={CHART_GRID_STROKE} />
                  <XAxis
                    type="number"
                    tickFormatter={(v: number) => formatCompactAmount(v, i18n.language)}
                    tick={CHART_TICK}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={96}
                    tick={CHART_TICK}
                    interval={0}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip formatter={(v) => krw(v)} {...CHART_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={CHART_LEGEND_STYLE} iconType="square" iconSize={10} />
                  <Bar
                    dataKey="included"
                    stackId="b"
                    name={t('dashboard.opsBudget.included')}
                    fill="var(--finance-primary)"
                  />
                  <Bar
                    dataKey="remaining"
                    stackId="b"
                    name={t('dashboard.opsBudget.remaining')}
                    fill="var(--finance-chart-muted)"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <SrTable
              caption={t('dashboard.opsBudget.usageChartTitle')}
              headers={[
                t('dashboard.opsBudget.colName'),
                t('dashboard.opsBudget.included'),
                t('dashboard.opsBudget.remaining')
              ]}
              rows={barData.map((d) => ({
                key: d.name,
                cells: [d.name, krw(d.included), krw(d.remaining)]
              }))}
            />
          </div>
        )}

        {tab === 'composition' && (
          <div role="img" aria-label={t('dashboard.opsBudget.compositionChartAriaLabel')}>
            <h4 className="mb-2 text-sm font-semibold text-finance-primary">
              {t('dashboard.opsBudget.compositionTitle')}
            </h4>
            {pieData.length === 0 ? (
              <p className="py-12 text-center text-sm text-finance-muted">
                {t('dashboard.opsBudget.noIncludedYet')}
              </p>
            ) : (
              <>
                <div style={{ height: MIN_PLOT_HEIGHT }}>
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        outerRadius={80}
                        innerRadius={48}
                        paddingAngle={1}
                        stroke="var(--finance-panel)"
                      >
                        {pieData.map((d) => (
                          <Cell key={d.name} fill={d.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => krw(v)} {...CHART_TOOLTIP_STYLE} />
                      <Legend wrapperStyle={CHART_LEGEND_STYLE} iconType="square" iconSize={10} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <SrTable
                  caption={t('dashboard.opsBudget.compositionTitle')}
                  headers={[t('dashboard.opsBudget.colName'), t('dashboard.opsBudget.included')]}
                  rows={pieData.map((d) => ({ key: d.name, cells: [d.name, krw(d.value)] }))}
                />
              </>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
