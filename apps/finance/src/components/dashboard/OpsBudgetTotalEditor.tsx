import { useTranslation } from 'react-i18next'
import { Button, TextField } from 'trust-ui-react'
import { krw } from './moneyFormat'
import { parseAmountInput } from './categoryForm'
import type { OpsBudgetCategoryEditor } from './useOpsBudgetCategoryEditor'
import { cn } from '../../lib/cn'

interface Props {
  editor: OpsBudgetCategoryEditor
}

export default function OpsBudgetTotalEditor({ editor }: Props) {
  const { t } = useTranslation()
  const { total, totalKrw, sumAllocated, isSaving } = editor
  const overAllocated = totalKrw > 0 && sumAllocated > totalKrw

  return (
    <div className="mb-4 border-b border-finance-border-soft pb-3">
      <p className="text-xs text-finance-muted">{t('dashboard.opsBudget.opsTotalBudget')}</p>
      {total.editing ? (
        <form
          className="mt-1 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void total.save()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') total.cancel()
          }}
        >
          <TextField
            size="sm"
            type="number"
            inputMode="numeric"
            min={0}
            value={total.value || ''}
            onChange={(e) => total.setValue(parseAmountInput(e.target.value))}
            aria-label={t('dashboard.opsBudget.opsTotalBudget')}
            autoFocus
            className="w-40"
          />
          <Button type="button" variant="ghost" size="sm" onClick={total.cancel}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={isSaving}>
            {t('common.save')}
          </Button>
        </form>
      ) : (
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-lg font-semibold tabular-nums text-finance-text">
            {krw(totalKrw)}
          </span>
          {!editor.readOnly && (
            <Button variant="ghost" size="sm" onClick={total.start}>
              {t('common.edit')}
            </Button>
          )}
          {totalKrw > 0 && (
            <span
              className={cn(
                'text-xs',
                overAllocated ? 'text-finance-danger' : 'text-finance-muted'
              )}
            >
              {t('dashboard.opsBudget.allocatedOfTotal', {
                allocated: sumAllocated.toLocaleString('en-US'),
                total: totalKrw.toLocaleString('en-US')
              })}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
