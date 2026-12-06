import type { KeyboardEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from 'trust-ui-react'
import type { RequestItem } from '../../types'
import ItemRow from '../ItemRow'
import { formatTotals, sumByCurrency } from '../../lib/currency'
import { MAX_ITEMS, type FieldError } from './requestFormModel'
import type { ItemUpdate } from './useRequestItems'

interface Props {
  items: RequestItem[]
  /** Stable row keys from useRequestItems, parallel to `items`. */
  keys: number[]
  hint: ReactNode
  errors: FieldError[]
  perKmRate?: number
  onUpdate: (index: number, update: ItemUpdate) => void
  onRemove: (index: number) => void
  onAdd: () => void
  onRoutePathChange: (index: number, path: number[] | undefined) => void
}

/**
 * Enter inside a row (typing a place name, an amount) would otherwise submit
 * the whole form and open the confirmation; rows are filled field by field.
 */
function keepEnterInsideRows(e: KeyboardEvent<HTMLDivElement>) {
  if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault()
}

export default function RequestItemsSection({
  items,
  keys,
  hint,
  errors,
  perKmRate,
  onUpdate,
  onRemove,
  onAdd,
  onRoutePathChange
}: Props) {
  const { t } = useTranslation()
  const totals = sumByCurrency(items)

  return (
    <section className="mb-6" data-field="items" aria-labelledby="request-items-heading">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h3 id="request-items-heading" className="text-sm font-semibold text-finance-primary">
          {t('field.items')} <span className="text-finance-danger">*</span>
        </h3>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onAdd}
          disabled={items.length >= MAX_ITEMS}
        >
          {t('form.addItem')}
        </Button>
      </div>
      <p className="mb-3 text-xs text-finance-muted">{hint}</p>
      <div
        className="divide-y divide-finance-border-soft sm:divide-y-0"
        onKeyDown={keepEnterInsideRows}
      >
        {items.map((item, i) => (
          <div key={keys[i]} className="py-3 first:pt-0 sm:py-1" data-field={`item-${i}`}>
            <ItemRow
              index={i}
              item={item}
              onChange={onUpdate}
              onRemove={onRemove}
              canRemove={items.length > 1}
              perKmRate={perKmRate}
              error={errors.find((e) => e.itemIndex === i)?.message}
              onRoutePathChange={(path) => onRoutePathChange(i, path)}
            />
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-end border-t border-finance-border-soft pt-3">
        <span className="text-sm font-semibold tabular-nums text-finance-text">
          {t('field.totalAmount')}: {formatTotals(totals.krw, totals.usd)}
        </span>
      </div>
    </section>
  )
}
