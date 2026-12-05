import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Checkbox, Tooltip } from 'trust-ui-react'
import type { AnnotatedOperationsItem } from '../../hooks/queries/useOpsBudget'
import { effectiveKrwForSnapshot } from './opsBudgetSelectors'
import { pickerItemId, submitterLabel, type PickerSortKey } from './opsBudgetPickerModel'
import { krw, usd } from './moneyFormat'
import type { OpsBudgetPickerList } from './useOpsBudgetPickerList'
import { TextSkeleton } from '../skeletons'
import { cn } from '../../lib/cn'

const ROW_GRID =
  'grid grid-cols-[auto_1fr_auto] gap-x-3 sm:grid-cols-[auto_minmax(80px,140px)_1fr_auto_auto]'

function SortHeader({
  label,
  sortKey,
  list
}: {
  label: string
  sortKey: PickerSortKey
  list: OpsBudgetPickerList
}) {
  const active = list.sortKey === sortKey
  return (
    <button
      type="button"
      onClick={() => list.sortBy(sortKey)}
      aria-pressed={active}
      className={cn(
        'flex min-h-8 select-none items-center gap-0.5 text-xs font-semibold',
        active ? 'text-finance-primary' : 'text-finance-muted hover:text-finance-primary'
      )}
    >
      {label}
      {active && <span aria-hidden>{list.sortDir === 'asc' ? '↑' : '↓'}</span>}
    </button>
  )
}

function ItemAmount({
  item,
  usdToKrwRate
}: {
  item: AnnotatedOperationsItem
  usdToKrwRate: number
}) {
  const { t } = useTranslation()
  if (item.snapshot.currency !== 'USD') {
    return <span>{krw(item.snapshot.amount)}</span>
  }
  const convertedKrw = effectiveKrwForSnapshot(item.snapshot, usdToKrwRate)
  const hint =
    usdToKrwRate > 0
      ? t('dashboard.opsBudget.usdConvertedHint', { amount: convertedKrw.toLocaleString('en-US') })
      : t('dashboard.opsBudget.usdNotDeducted')
  return (
    <span className="text-finance-muted">
      <Tooltip content={hint}>
        <span tabIndex={0}>{usd(item.snapshot.amountUsd)}</span>
      </Tooltip>
      {usdToKrwRate > 0 && (
        <span className="block text-[11px] text-finance-muted">≈{krw(convertedKrw)}</span>
      )}
    </span>
  )
}

function ItemRow({
  item,
  list,
  categoryName,
  usdToKrwRate
}: {
  item: AnnotatedOperationsItem
  list: OpsBudgetPickerList
  categoryName: string | null
  usdToKrwRate: number
}) {
  const { t } = useTranslation()
  const id = pickerItemId(item)
  const included = item.assignedCategoryId !== null
  return (
    <li className={cn(ROW_GRID, 'items-start px-1 py-2 text-sm', included && 'opacity-60')}>
      {included ? (
        <span className="w-5" />
      ) : (
        <Checkbox
          checked={list.selected.has(id)}
          onChange={() => list.toggle(id)}
          aria-label={`${submitterLabel(item)} - ${item.snapshot.description}`}
        />
      )}

      <div className="min-w-0">
        <div className="truncate font-medium">{submitterLabel(item)}</div>
        <div className="text-xs text-finance-muted">
          {item.snapshot.date} · {item.snapshot.session}
        </div>
        <div className="truncate text-xs text-finance-muted sm:hidden">
          {item.snapshot.description}
        </div>
        {/* trust-ui's unlayered display beats sm:hidden on the Badge itself. */}
        {categoryName && (
          <div className="mt-0.5 sm:hidden">
            <Badge size="sm" variant="subtle" color="success">
              {t('dashboard.opsBudget.alreadyIncludedChip', { name: categoryName })}
            </Badge>
          </div>
        )}
      </div>

      <div className="hidden min-w-0 sm:block">
        <div className="truncate text-finance-muted">{item.snapshot.description}</div>
        {categoryName && (
          <Badge size="sm" variant="subtle" color="success" className="mt-0.5">
            {t('dashboard.opsBudget.alreadyIncludedChip', { name: categoryName })}
          </Badge>
        )}
      </div>

      <div className="text-right font-mono whitespace-nowrap tabular-nums">
        <ItemAmount item={item} usdToKrwRate={usdToKrwRate} />
        <span className="block font-mono text-xs text-finance-muted sm:hidden">
          {item.snapshot.budgetCode}
        </span>
      </div>

      <span className="hidden font-mono text-xs text-finance-muted sm:block">
        {item.snapshot.budgetCode}
      </span>
    </li>
  )
}

/** The list's header and rows, shown with the "items shown" line while items load. */
export function OpsBudgetPickerItemListSkeleton() {
  return (
    <div aria-busy="true">
      <p className="mb-2 text-xs">
        <TextSkeleton w={8} />
      </p>
      <div className={cn(ROW_GRID, 'mb-1 items-center border-b border-finance-border px-1 pb-1')}>
        <span className="w-5" />
        <span className="flex min-h-8 items-center text-xs">
          <TextSkeleton w={3} />
        </span>
        <span className="hidden text-xs sm:block">
          <TextSkeleton w={3} />
        </span>
        <span className="flex min-h-8 items-center text-xs">
          <TextSkeleton w={3} />
        </span>
        <span className="hidden min-h-8 items-center text-xs sm:flex">
          <TextSkeleton w={3} />
        </span>
      </div>
      <ul className="divide-y divide-finance-border-soft">
        {Array.from({ length: 5 }, (_, i) => (
          <li key={i} className={cn(ROW_GRID, 'items-start px-1 py-2 text-sm')}>
            <span className="w-5" />
            <div className="min-w-0">
              <TextSkeleton w={4} className="block w-fit font-medium" />
              <TextSkeleton w={8} className="block w-fit text-xs" />
              <TextSkeleton w={10} className="block w-fit text-xs sm:hidden" />
            </div>
            <div className="hidden min-w-0 sm:block">
              <TextSkeleton w={10} />
            </div>
            <div className="text-right">
              <TextSkeleton w={5} className="block w-fit ml-auto" />
              <TextSkeleton w={3} className="ml-auto block w-fit text-xs sm:hidden" />
            </div>
            <span className="hidden text-xs sm:block">
              <TextSkeleton w={3} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function OpsBudgetPickerItemList({
  list,
  categoryNameById,
  usdToKrwRate
}: {
  list: OpsBudgetPickerList
  categoryNameById: Map<string, string>
  usdToKrwRate: number
}) {
  const { t } = useTranslation()
  const loadMoreRef = useRef<HTMLDivElement>(null)
  const { hasMore, showMore } = list

  useEffect(() => {
    const sentinel = loadMoreRef.current
    if (!sentinel || !hasMore) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) showMore()
      },
      { rootMargin: '120px' }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasMore, showMore])

  return (
    <div>
      <div className={cn(ROW_GRID, 'mb-1 items-center border-b border-finance-border px-1 pb-1')}>
        <span className="w-5" />
        <SortHeader
          label={t('dashboard.opsBudget.sortSubmitter')}
          sortKey="submitter"
          list={list}
        />
        <span className="hidden text-xs font-semibold text-finance-muted sm:block">
          {t('dashboard.opsBudget.colDescription')}
        </span>
        <SortHeader label={t('dashboard.opsBudget.sortAmount')} sortKey="amount" list={list} />
        <span className="hidden sm:block">
          <SortHeader label={t('dashboard.opsBudget.sortCode')} sortKey="code" list={list} />
        </span>
      </div>

      <ul className="divide-y divide-finance-border-soft">
        {list.visibleItems.map((item) => (
          <ItemRow
            key={pickerItemId(item)}
            item={item}
            list={list}
            usdToKrwRate={usdToKrwRate}
            categoryName={
              item.assignedCategoryId !== null
                ? (categoryNameById.get(item.assignedCategoryId) ?? item.assignedCategoryId)
                : null
            }
          />
        ))}
      </ul>

      <div ref={loadMoreRef} className="h-4" />
    </div>
  )
}
