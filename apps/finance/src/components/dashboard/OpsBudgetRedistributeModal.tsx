import { Button, Dialog, TextField } from 'trust-ui-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { krw } from './moneyFormat'
import { cn } from '../../lib/cn'

interface PoolEntry {
  id: string
  name: string
  allocatedKrw: number
  /** Cap on the deduction; defaults to allocatedKrw. Category-overflow mode limits it to
   *  the source category's still-unspent budget. */
  maxDeduction?: number
}

interface Props {
  pool: Array<PoolEntry>
  deficit: number
  sourceLabel: string
  /** null/0 → category-overflow mode: only the overflow amount is shown as context. */
  totalKrw: number | null
  newSumBeforeRedistribute?: number
  applying?: boolean
  onApply: (deductions: Record<string, number>) => void
  onCancel: () => void
}

function capOf(p: PoolEntry) {
  return p.maxDeduction ?? p.allocatedKrw
}

function equalSplit(pool: PoolEntry[], deficit: number): Record<string, number> {
  const next: Record<string, number> = Object.fromEntries(pool.map((p) => [p.id, 0]))
  const eligible = pool.filter((p) => capOf(p) > 0)
  if (eligible.length === 0) return next
  const per = Math.floor(deficit / eligible.length)
  const remainder = deficit - per * eligible.length
  eligible.forEach((p, idx) => {
    next[p.id] = Math.min(capOf(p), per + (idx === 0 ? remainder : 0))
  })
  let stillNeeded = deficit - Object.values(next).reduce((s, v) => s + v, 0)
  for (const p of eligible) {
    if (stillNeeded <= 0) break
    const add = Math.min(capOf(p) - next[p.id], stillNeeded)
    next[p.id] += add
    stillNeeded -= add
  }
  return next
}

function ContextLine({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className={cn('flex justify-between', danger && 'font-semibold text-finance-danger')}>
      <span className={danger ? '' : 'text-finance-muted'}>{label}</span>
      <span className="font-mono">{value}</span>
    </div>
  )
}

export default function OpsBudgetRedistributeModal({
  pool,
  deficit,
  sourceLabel,
  totalKrw,
  newSumBeforeRedistribute,
  applying = false,
  onApply,
  onCancel
}: Props) {
  const { t } = useTranslation()
  const [deductions, setDeductions] = useState<Record<string, number>>(() =>
    Object.fromEntries(pool.map((p) => [p.id, 0]))
  )

  const sumDeducted = useMemo(
    () => Object.values(deductions).reduce((s, v) => s + (v || 0), 0),
    [deductions]
  )
  const balanced = sumDeducted === deficit
  const overDeducted = sumDeducted > deficit
  const sumTone = balanced
    ? 'text-finance-accent'
    : overDeducted
      ? 'text-finance-danger'
      : 'text-finance-warning'

  const updateDeduction = (id: string, val: number, cap: number) => {
    const clamped = Math.max(0, Math.min(cap, Math.floor(val) || 0))
    setDeductions((prev) => ({ ...prev, [id]: clamped }))
  }

  const close = () => {
    if (!applying) onCancel()
  }

  return (
    <Dialog open onClose={close} size="md" closeOnBackdrop={false}>
      <Dialog.Title onClose={close}>{t('dashboard.opsBudget.redistributeTitle')}</Dialog.Title>
      <Dialog.Content>
        <p className="mb-3 text-sm text-finance-body">{sourceLabel}</p>

        <div className="mb-4 space-y-1 rounded border border-finance-border-soft bg-finance-surface p-3 text-xs">
          {totalKrw ? (
            <>
              <ContextLine label={t('dashboard.opsBudget.opsTotalBudget')} value={krw(totalKrw)} />
              <ContextLine
                label={t('dashboard.opsBudget.newSumBefore')}
                value={krw(newSumBeforeRedistribute ?? 0)}
              />
              <ContextLine
                label={t('dashboard.opsBudget.deficit')}
                value={`-${krw(deficit)}`}
                danger
              />
            </>
          ) : (
            <ContextLine
              label={t('dashboard.opsBudget.overflowDeficit')}
              value={krw(deficit)}
              danger
            />
          )}
        </div>

        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs text-finance-muted">
            {t('dashboard.opsBudget.takeFromHelp')}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setDeductions(equalSplit(pool, deficit))}
            disabled={pool.length === 0}
          >
            {t('dashboard.opsBudget.equalSplit')}
          </Button>
        </div>

        {pool.length === 0 ? (
          <p className="rounded border border-finance-border-soft px-3 py-4 text-center text-xs text-finance-muted">
            {t('dashboard.opsBudget.noCategoriesToRedistribute')}
          </p>
        ) : (
          <ul className="divide-y divide-finance-border-soft rounded border border-finance-border-soft">
            {pool.map((p) => {
              const cap = capOf(p)
              const deduction = deductions[p.id] ?? 0
              return (
                <li
                  key={p.id}
                  className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.name}</p>
                    <p className="text-xs text-finance-muted tabular-nums">
                      {t('dashboard.opsBudget.currentAlloc')} {krw(p.allocatedKrw)} →{' '}
                      {t('dashboard.opsBudget.afterChange')} {krw(p.allocatedKrw - deduction)}
                    </p>
                    {p.maxDeduction !== undefined && p.maxDeduction < p.allocatedKrw && (
                      <p className="text-[11px] text-finance-muted">
                        {t('dashboard.opsBudget.maxDeductibleHint', {
                          amount: p.maxDeduction.toLocaleString('en-US')
                        })}
                      </p>
                    )}
                  </div>
                  <TextField
                    size="sm"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={cap}
                    value={deduction || ''}
                    onChange={(e) => updateDeduction(p.id, Number(e.target.value), cap)}
                    aria-label={`${p.name} ${t('dashboard.opsBudget.takeFrom')}`}
                    className="w-28 text-right"
                  />
                </li>
              )
            })}
          </ul>
        )}

        <div className="mt-3 flex items-center justify-between">
          <span className="text-xs text-finance-muted">{t('dashboard.opsBudget.sumDeducted')}</span>
          <span className={cn('font-mono text-sm font-semibold', sumTone)}>
            {krw(sumDeducted)} / {krw(deficit)}
          </span>
        </div>
      </Dialog.Content>
      <Dialog.Actions>
        <Button type="button" variant="ghost" onClick={close} disabled={applying}>
          {t('common.cancel')}
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!balanced || pool.length === 0}
          loading={applying}
          onClick={() => onApply(deductions)}
        >
          {t('common.apply')}
        </Button>
      </Dialog.Actions>
    </Dialog>
  )
}
