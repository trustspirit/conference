import { useTranslation } from 'react-i18next'
import { Button, Select, TextField } from 'trust-ui-react'
import type { OpsBudgetCategory } from '../../types'
import { categoryColor, type CategoryTotals, type OpsBudgetTotals } from './opsBudgetSelectors'
import { krw, usdOrDash } from './moneyFormat'
import CategorySwatch from './CategorySwatch'
import { parseAmountInput, useBudgetCodeOptions } from './categoryForm'
import type { CategoryDraft, OpsBudgetCategoryEditor } from './useOpsBudgetCategoryEditor'
import { cn } from '../../lib/cn'

interface Props {
  editor: OpsBudgetCategoryEditor
}

function CategoryCardForm<T extends CategoryDraft>({
  value,
  onChange,
  onSave,
  onCancel,
  saving,
  autoFocusName
}: {
  value: T
  onChange: (next: T) => void
  onSave: () => void
  onCancel: () => void
  saving: boolean
  autoFocusName?: boolean
}) {
  const { t } = useTranslation()
  const budgetOptions = useBudgetCodeOptions()
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        onSave()
      }}
    >
      <TextField
        size="sm"
        fullWidth
        label={t('dashboard.opsBudget.colName')}
        value={value.name}
        autoFocus={autoFocusName}
        onChange={(e) => onChange({ ...value, name: e.target.value })}
        placeholder={t('dashboard.opsBudget.namePlaceholder')}
      />
      <Select
        size="sm"
        fullWidth
        label={t('dashboard.opsBudget.colBudgetCode')}
        options={budgetOptions}
        value={String(value.budgetCode)}
        onChange={(v) => onChange({ ...value, budgetCode: Number(v) })}
      />
      <TextField
        size="sm"
        fullWidth
        type="number"
        min={0}
        inputMode="numeric"
        label={t('dashboard.opsBudget.colAllocated')}
        value={value.allocatedKrw || ''}
        onChange={(e) => onChange({ ...value, allocatedKrw: parseAmountInput(e.target.value) })}
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" variant="primary" size="sm" loading={saving}>
          {t('common.save')}
        </Button>
      </div>
    </form>
  )
}

function FigureList({
  rows
}: {
  rows: Array<{ label: string; value: string; danger?: boolean; strong?: boolean }>
}) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
      {rows.map((row) => (
        <div key={row.label} className="flex justify-between gap-2">
          <dt className="text-finance-muted">{row.label}</dt>
          <dd
            className={cn(
              'tabular-nums',
              row.strong && 'font-semibold',
              row.danger && 'font-semibold text-finance-danger'
            )}
          >
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function CategoryCard({
  category,
  totals,
  editor
}: {
  category: OpsBudgetCategory
  totals: CategoryTotals
  editor: OpsBudgetCategoryEditor
}) {
  const { t } = useTranslation()
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
          <CategorySwatch color={categoryColor(category)} />
          <span className="truncate">{category.name}</span>
          <span className="shrink-0 font-mono text-xs text-finance-muted">
            {category.budgetCode}
          </span>
        </span>
        {!editor.readOnly && (
          <span className="flex shrink-0 gap-1">
            <Button variant="ghost" size="sm" onClick={() => editor.edit.start(category)}>
              {t('common.edit')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-finance-danger"
              loading={editor.deletingId === category.id}
              onClick={() => editor.remove(category)}
            >
              {t('common.delete')}
            </Button>
          </span>
        )}
      </div>
      <div className="mt-2">
        <FigureList
          rows={[
            { label: t('dashboard.opsBudget.colAllocated'), value: krw(category.allocatedKrw) },
            { label: t('dashboard.opsBudget.colIncluded'), value: krw(totals.includedKrw) },
            { label: 'USD', value: usdOrDash(totals.includedUsd) },
            {
              label: t('dashboard.opsBudget.colRemaining'),
              value: krw(totals.remainingKrw),
              danger: totals.remainingKrw < 0
            },
            {
              label: t('dashboard.opsBudget.colUsage'),
              value: category.allocatedKrw > 0 ? `${(totals.usageRatio * 100).toFixed(0)}%` : '—'
            }
          ]}
        />
      </div>
    </>
  )
}

function GrandTotals({ totals }: { totals: OpsBudgetTotals }) {
  const { t } = useTranslation()
  return (
    <div className="rounded-lg border border-finance-border bg-finance-surface p-3">
      <p className="mb-1 text-sm font-medium">{t('dashboard.opsBudget.totals')}</p>
      <FigureList
        rows={[
          {
            label: t('dashboard.opsBudget.colAllocated'),
            value: krw(totals.grandAllocatedKrw),
            strong: true
          },
          {
            label: t('dashboard.opsBudget.colIncluded'),
            value: krw(totals.grandTotalKrw),
            strong: true
          },
          { label: 'USD', value: usdOrDash(totals.grandTotalUsd), strong: true },
          {
            label: t('dashboard.opsBudget.colRemaining'),
            value: krw(totals.grandRemainingKrw),
            strong: true,
            danger: totals.grandRemainingKrw < 0
          }
        ]}
      />
    </div>
  )
}

export default function OpsBudgetCategoryCards({ editor }: Props) {
  const { t } = useTranslation()
  const { categories, totals, edit, add, isSaving } = editor

  return (
    <div className="space-y-2">
      {categories.map((category) => (
        <div key={category.id} className="rounded-lg border border-finance-border p-3">
          {edit.draft?.id === category.id ? (
            <CategoryCardForm
              value={edit.draft}
              onChange={edit.setDraft}
              onSave={edit.save}
              onCancel={edit.cancel}
              saving={isSaving}
            />
          ) : (
            <CategoryCard
              category={category}
              totals={totals.byCategory[category.id]}
              editor={editor}
            />
          )}
        </div>
      ))}

      {add.open && (
        <div className="rounded-lg border border-finance-border p-3">
          <CategoryCardForm
            value={add.value}
            onChange={add.setValue}
            onSave={add.save}
            onCancel={add.cancel}
            saving={isSaving}
            autoFocusName
          />
        </div>
      )}

      {categories.length === 0 && !add.open && (
        <p className="py-6 text-center text-sm text-finance-muted">
          {t('dashboard.opsBudget.noCategories')}
        </p>
      )}

      {categories.length > 0 && <GrandTotals totals={totals} />}
    </div>
  )
}
