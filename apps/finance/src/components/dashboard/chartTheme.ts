import type { CSSProperties } from 'react'

export const CHART_TICK = { fontSize: 11, fill: 'var(--finance-muted)' }
export const CHART_GRID_STROKE = 'var(--finance-border-soft)'
export const CHART_AREA_FILL_OPACITY = 0.08
export const CHART_LEGEND_STYLE: CSSProperties = { fontSize: 12, color: 'var(--finance-body)' }

export const CHART_TOOLTIP_STYLE = {
  contentStyle: {
    backgroundColor: 'var(--finance-panel)',
    border: '1px solid var(--finance-border)',
    borderRadius: 4,
    boxShadow: 'none',
    fontSize: 12
  } satisfies CSSProperties,
  labelStyle: { color: 'var(--finance-text)', fontWeight: 600 } satisfies CSSProperties,
  itemStyle: { color: 'var(--finance-body)' } satisfies CSSProperties,
  cursor: { fill: 'var(--finance-primary-subtle)' }
}

/** Axis label in 만/억 for Korean, k/B otherwise. */
export function formatCompactAmount(value: number, language: string): string {
  const isKo = language === 'ko'
  if (value >= 100000000)
    return `${(value / 100000000).toFixed(value % 100000000 === 0 ? 0 : 1)}${isKo ? '억' : 'B'}`
  if (value >= 10000) return `${(value / 10000).toFixed(0)}${isKo ? '만' : 'k'}`
  return value.toLocaleString('en-US')
}
