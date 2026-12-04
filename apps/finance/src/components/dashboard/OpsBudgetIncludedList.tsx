import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useToast, Badge, Button, TextField } from 'trust-ui-react'
import { useRemoveInclusion } from '../../hooks/queries/useOpsBudget'
import type { OpsBudgetCategory, OpsBudgetInclusion, RequestStatus } from '../../types'
import EmptyState from '../EmptyState'
import { categoryColor, effectiveKrwForSnapshot } from './opsBudgetSelectors'
import { OPS_BUDGET_INCLUDED_PAGE_SIZE, LoadMoreButton } from './listPaging'
import FilterChips from './FilterChips'
import CategorySwatch from './CategorySwatch'
import { krw, usd } from './moneyFormat'
import ConfirmActionDialog, { type ConfirmAction } from '../settings/ConfirmActionDialog'

const PAGE_SIZE = OPS_BUDGET_INCLUDED_PAGE_SIZE
const ALL_CATEGORIES = '__all__'

interface Props {
  projectId: string
  categories: OpsBudgetCategory[]
  inclusions: OpsBudgetInclusion[]
  usdToKrwRate: number
  readOnly: boolean
}

const STALE_STATUSES: ReadonlySet<RequestStatus> = new Set(['cancelled', 'force_rejected'])

function InclusionAmount({
  inclusion,
  usdToKrwRate
}: {
  inclusion: OpsBudgetInclusion
  usdToKrwRate: number
}) {
  const { snapshot } = inclusion
  if (snapshot.currency !== 'USD') return <>{krw(snapshot.amount)}</>
  return (
    <span className="text-finance-muted">
      {usd(snapshot.amountUsd)}
      {usdToKrwRate > 0 && (
        <span className="block text-[11px]">
          ≈{krw(Math.round(snapshot.amountUsd * usdToKrwRate))}
        </span>
      )}
    </span>
  )
}

export default function OpsBudgetIncludedList({
  projectId,
  categories,
  inclusions,
  usdToKrwRate,
  readOnly
}: Props) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const remove = useRemoveInclusion()
  const [categoryFilter, setCategoryFilterValue] = useState<string>(ALL_CATEGORIES)
  const [search, setSearchValue] = useState('')
  const [visible, setVisible] = useState(PAGE_SIZE)
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null)

  const setCategoryFilter = (id: string) => {
    setCategoryFilterValue(id)
    setVisible(PAGE_SIZE)
  }
  const setSearch = (value: string) => {
    setSearchValue(value)
    setVisible(PAGE_SIZE)
  }

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])

  const filtered = useMemo(() => {
    let list = [...inclusions].sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime())
    if (categoryFilter !== ALL_CATEGORIES) {
      list = list.filter((i) => i.categoryId === categoryFilter)
    }
    const q = search.trim().toLowerCase()
    if (q) {
      list = list.filter((i) => {
        const cat = categoryMap.get(i.categoryId)
        return (
          (i.snapshot.submitterName || '').toLowerCase().includes(q) ||
          i.snapshot.payee.toLowerCase().includes(q) ||
          i.snapshot.description.toLowerCase().includes(q) ||
          i.snapshot.session.toLowerCase().includes(q) ||
          (cat?.name ?? '').toLowerCase().includes(q)
        )
      })
    }
    return list
  }, [inclusions, categoryFilter, search, categoryMap])

  const visibleRows = filtered.slice(0, visible)
  const hasMore = filtered.length > visibleRows.length

  const subtotalKrw = filtered.reduce(
    (s, i) => s + effectiveKrwForSnapshot(i.snapshot, usdToKrwRate),
    0
  )
  const subtotalUsd = filtered.reduce(
    (s, i) => s + (i.snapshot.currency === 'USD' ? i.snapshot.amountUsd : 0),
    0
  )

  const askRemove = (incId: string) =>
    setConfirm({
      title: t('dashboard.opsBudget.confirmRemoveTitle'),
      message: t('dashboard.opsBudget.confirmRemove'),
      confirmLabel: t('dashboard.opsBudget.exclude'),
      tone: 'danger',
      run: async () => {
        try {
          await remove.mutateAsync({ projectId, inclusionId: incId })
          toast({ variant: 'success', message: t('dashboard.opsBudget.removed') })
        } catch (err) {
          toast({
            variant: 'danger',
            message: `${t('common.saveError')}: ${(err as Error).message}`
          })
          throw err
        }
      }
    })

  const removingId = remove.isPending ? remove.variables?.inclusionId : undefined

  return (
    <section className="finance-panel rounded-lg p-4 sm:p-6">
      <h3 className="mb-3 text-sm font-semibold text-finance-primary">
        {t('dashboard.opsBudget.allInclusionsTitle')}
      </h3>

      <FilterChips
        ariaLabel={t('dashboard.opsBudget.categorySelectLabel')}
        value={categoryFilter}
        onChange={setCategoryFilter}
        options={[
          { value: ALL_CATEGORIES, label: t('dashboard.opsBudget.chipAll') },
          ...categories.map((c) => ({ value: c.id, label: c.name, swatch: categoryColor(c) }))
        ]}
      />

      <TextField
        size="sm"
        fullWidth
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t('dashboard.opsBudget.searchAllPlaceholder')}
        aria-label={t('dashboard.opsBudget.searchAllPlaceholder')}
      />

      <div className="mt-3">
        {filtered.length === 0 ? (
          <EmptyState
            title={
              inclusions.length === 0
                ? t('dashboard.opsBudget.noIncludedYet')
                : t('dashboard.opsBudget.noIncludedItems')
            }
          />
        ) : (
          <>
            <ul className="divide-y divide-finance-border-soft border-y border-finance-border-soft">
              {visibleRows.map((inc) => {
                const cat = categoryMap.get(inc.categoryId)
                return (
                  <li key={inc.id} className="flex items-start gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/request/${inc.requestId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block truncate text-sm hover:underline"
                      >
                        <span className="font-medium">
                          {inc.snapshot.submitterName || inc.snapshot.payee}
                        </span>
                        {' · '}
                        <span className="text-finance-muted">{inc.snapshot.description}</span>
                      </Link>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-finance-muted">
                        {cat && (
                          <button
                            type="button"
                            onClick={() => setCategoryFilter(cat.id)}
                            className="inline-flex items-center gap-1 text-finance-body hover:text-finance-primary hover:underline"
                          >
                            <CategorySwatch color={categoryColor(cat)} className="h-2 w-2" />
                            {cat.name}
                          </button>
                        )}
                        <span>
                          {inc.snapshot.date} · {inc.snapshot.session} · {inc.snapshot.budgetCode}
                        </span>
                        {STALE_STATUSES.has(inc.snapshot.requestStatus) && (
                          <Badge size="sm" variant="subtle" color="warning">
                            {t('dashboard.opsBudget.staleSource')}
                          </Badge>
                        )}
                      </p>
                    </div>
                    <span className="shrink-0 text-right font-mono text-sm tabular-nums">
                      <InclusionAmount inclusion={inc} usdToKrwRate={usdToKrwRate} />
                    </span>
                    {!readOnly && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="shrink-0 text-finance-danger"
                        loading={removingId === inc.id}
                        onClick={() => askRemove(inc.id)}
                      >
                        {t('dashboard.opsBudget.exclude')}
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
            {hasMore && (
              <LoadMoreButton
                remaining={filtered.length - visibleRows.length}
                onClick={() => setVisible((v) => v + PAGE_SIZE)}
              />
            )}
          </>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-finance-muted">
          {t('dashboard.opsBudget.totalCount', { count: filtered.length })}
        </span>
        <span className="flex gap-3 tabular-nums">
          <span className="text-finance-muted">{t('dashboard.opsBudget.subtotal')}</span>
          <span className="font-semibold">{krw(subtotalKrw)}</span>
          {usdToKrwRate <= 0 && subtotalUsd > 0 && (
            <span className="font-semibold">{usd(subtotalUsd)}</span>
          )}
        </span>
      </div>
      <ConfirmActionDialog action={confirm} onClose={() => setConfirm(null)} />
    </section>
  )
}
