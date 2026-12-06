import { useTranslation } from 'react-i18next'
import { Button, Select, TextField } from 'trust-ui-react'
import FinanceTable from '../table/FinanceTable'
import type { OpsBudgetCategory } from '../../types'
import { categoryColor, type CategoryTotals } from './opsBudgetSelectors'
import { krw, usdOrDash } from './moneyFormat'
import CategorySwatch from './CategorySwatch'
import { inlineEditKeys, parseAmountInput, useBudgetCodeOptions } from './categoryForm'
import type { CategoryDraft, OpsBudgetCategoryEditor } from './useOpsBudgetCategoryEditor'
import { cn } from '../../lib/cn'

const COLUMN_COUNT = 8

interface Props {
  editor: OpsBudgetCategoryEditor
}

function SaveCancelButtons({
  onSave,
  onCancel,
  saving
}: {
  onSave: () => void
  onCancel: () => void
  saving: boolean
}) {
  const { t } = useTranslation()
  return (
    <span className="flex justify-end gap-1">
      <Button variant="ghost" size="sm" onClick={onCancel}>
        {t('common.cancel')}
      </Button>
      <Button variant="primary" size="sm" onClick={onSave} loading={saving}>
        {t('common.save')}
      </Button>
    </span>
  )
}

function DraftCells<T extends CategoryDraft>({
  value,
  onChange,
  onSave,
  onCancel,
  swatch,
  autoFocusName
}: {
  value: T
  onChange: (next: T) => void
  onSave: () => void
  onCancel: () => void
  swatch?: string
  autoFocusName?: boolean
}) {
  const { t } = useTranslation()
  const budgetOptions = useBudgetCodeOptions()
  const keys = inlineEditKeys(onSave, onCancel)
  return (
    <>
      <FinanceTable.Td size="compact">
        <span className="flex items-center gap-2">
          {swatch && <CategorySwatch color={swatch} />}
          <TextField
            size="sm"
            fullWidth
            autoFocus={autoFocusName}
            value={value.name}
            onChange={(e) => onChange({ ...value, name: e.target.value })}
            onKeyDown={keys}
            aria-label={t('dashboard.opsBudget.colName')}
            placeholder={t('dashboard.opsBudget.namePlaceholder')}
          />
        </span>
      </FinanceTable.Td>
      <FinanceTable.Td size="compact">
        <Select
          size="sm"
          aria-label={t('dashboard.opsBudget.colBudgetCode')}
          options={budgetOptions}
          value={String(value.budgetCode)}
          onChange={(v) => onChange({ ...value, budgetCode: Number(v) })}
        />
      </FinanceTable.Td>
      <FinanceTable.Td size="compact" align="right">
        <TextField
          size="sm"
          type="number"
          min={0}
          inputMode="numeric"
          value={value.allocatedKrw || ''}
          onChange={(e) => onChange({ ...value, allocatedKrw: parseAmountInput(e.target.value) })}
          onKeyDown={keys}
          aria-label={t('dashboard.opsBudget.colAllocated')}
          className="w-28 text-right"
        />
      </FinanceTable.Td>
    </>
  )
}

function FigureCells({
  category,
  allocatedKrw,
  totals
}: {
  category?: OpsBudgetCategory
  allocatedKrw: number
  totals: CategoryTotals
}) {
  return (
    <>
      {category && (
        <FinanceTable.Td size="compact" align="right" className="tabular-nums">
          {krw(category.allocatedKrw)}
        </FinanceTable.Td>
      )}
      <FinanceTable.Td size="compact" align="right" className="tabular-nums">
        {krw(totals.includedKrw)}
      </FinanceTable.Td>
      <FinanceTable.Td size="compact" align="right" className="tabular-nums">
        {usdOrDash(totals.includedUsd)}
      </FinanceTable.Td>
      <FinanceTable.Td
        size="compact"
        align="right"
        className={cn(
          'tabular-nums',
          totals.remainingKrw < 0 && 'font-semibold text-finance-danger'
        )}
      >
        {krw(totals.remainingKrw)}
      </FinanceTable.Td>
      <FinanceTable.Td size="compact" align="right" className="tabular-nums">
        {allocatedKrw > 0 ? `${(totals.usageRatio * 100).toFixed(0)}%` : '—'}
      </FinanceTable.Td>
    </>
  )
}

function CategoryRow({
  category,
  totals,
  editor
}: {
  category: OpsBudgetCategory
  totals: CategoryTotals
  editor: OpsBudgetCategoryEditor
}) {
  const { t } = useTranslation()
  const { edit, isSaving } = editor
  const draft = edit.draft?.id === category.id ? edit.draft : null

  if (draft) {
    return (
      <FinanceTable.Row hover={false}>
        <DraftCells
          value={draft}
          onChange={edit.setDraft}
          onSave={edit.save}
          onCancel={edit.cancel}
          swatch={categoryColor(category)}
        />
        <FigureCells allocatedKrw={category.allocatedKrw} totals={totals} />
        <FinanceTable.Td size="compact" align="right">
          <SaveCancelButtons onSave={edit.save} onCancel={edit.cancel} saving={isSaving} />
        </FinanceTable.Td>
      </FinanceTable.Row>
    )
  }

  return (
    <FinanceTable.Row hover>
      <FinanceTable.Td size="compact">
        <span className="flex items-center gap-2">
          <CategorySwatch color={categoryColor(category)} />
          <span className="font-medium">{category.name}</span>
        </span>
      </FinanceTable.Td>
      <FinanceTable.Td size="compact">
        <span className="font-mono">{category.budgetCode}</span>
      </FinanceTable.Td>
      <FigureCells category={category} allocatedKrw={category.allocatedKrw} totals={totals} />
      <FinanceTable.Td size="compact" align="right">
        {!editor.readOnly && (
          <span className="flex justify-end gap-1">
            <Button variant="ghost" size="sm" onClick={() => edit.start(category)}>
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
      </FinanceTable.Td>
    </FinanceTable.Row>
  )
}

export default function OpsBudgetCategoryDesktopTable({ editor }: Props) {
  const { t } = useTranslation()
  const { categories, totals, add, isSaving } = editor

  return (
    <FinanceTable variant="embedded" minWidthClassName="min-w-[760px]">
      <FinanceTable.Head>
        <tr>
          <FinanceTable.Th size="compact">{t('dashboard.opsBudget.colName')}</FinanceTable.Th>
          <FinanceTable.Th size="compact">{t('dashboard.opsBudget.colBudgetCode')}</FinanceTable.Th>
          <FinanceTable.Th size="compact" align="right">
            {t('dashboard.opsBudget.colAllocated')}
          </FinanceTable.Th>
          <FinanceTable.Th size="compact" align="right">
            {t('dashboard.opsBudget.colIncluded')}
          </FinanceTable.Th>
          <FinanceTable.Th size="compact" align="right">
            USD
          </FinanceTable.Th>
          <FinanceTable.Th size="compact" align="right">
            {t('dashboard.opsBudget.colRemaining')}
          </FinanceTable.Th>
          <FinanceTable.Th size="compact" align="right">
            {t('dashboard.opsBudget.colUsage')}
          </FinanceTable.Th>
          <FinanceTable.Th size="compact" align="right">
            {t('common.actions')}
          </FinanceTable.Th>
        </tr>
      </FinanceTable.Head>
      <FinanceTable.Body>
        {categories.map((category) => (
          <CategoryRow
            key={category.id}
            category={category}
            totals={totals.byCategory[category.id]}
            editor={editor}
          />
        ))}

        {add.open && (
          <FinanceTable.Row hover={false}>
            <DraftCells
              value={add.value}
              onChange={add.setValue}
              onSave={add.save}
              onCancel={add.cancel}
              autoFocusName
            />
            <FinanceTable.Td size="compact" colSpan={4} />
            <FinanceTable.Td size="compact" align="right">
              <SaveCancelButtons onSave={add.save} onCancel={add.cancel} saving={isSaving} />
            </FinanceTable.Td>
          </FinanceTable.Row>
        )}

        {categories.length === 0 && !add.open && (
          <FinanceTable.Row hover={false}>
            <FinanceTable.Td
              size="compact"
              colSpan={COLUMN_COUNT}
              align="center"
              className="py-6 text-finance-muted"
            >
              {t('dashboard.opsBudget.noCategories')}
            </FinanceTable.Td>
          </FinanceTable.Row>
        )}
      </FinanceTable.Body>
      {categories.length > 0 && (
        <FinanceTable.Footer>
          <tr>
            <FinanceTable.Td size="compact" colSpan={2} align="right" className="font-medium">
              {t('dashboard.opsBudget.totals')}
            </FinanceTable.Td>
            <FinanceTable.Td size="compact" align="right" className="font-semibold tabular-nums">
              {krw(totals.grandAllocatedKrw)}
            </FinanceTable.Td>
            <FinanceTable.Td size="compact" align="right" className="font-semibold tabular-nums">
              {krw(totals.grandTotalKrw)}
            </FinanceTable.Td>
            <FinanceTable.Td size="compact" align="right" className="font-semibold tabular-nums">
              {usdOrDash(totals.grandTotalUsd)}
            </FinanceTable.Td>
            <FinanceTable.Td
              size="compact"
              align="right"
              className={cn(
                'font-semibold tabular-nums',
                totals.grandRemainingKrw < 0 && 'text-finance-danger'
              )}
            >
              {krw(totals.grandRemainingKrw)}
            </FinanceTable.Td>
            <FinanceTable.Td size="compact" colSpan={2} />
          </tr>
        </FinanceTable.Footer>
      )}
    </FinanceTable>
  )
}
