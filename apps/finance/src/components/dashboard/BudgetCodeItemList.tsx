import { TextField } from 'trust-ui-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { UNIQUE_BUDGET_CODES } from '../../constants/budgetCodes'
import { BUDGET_COUNTED_STATUSES } from '../../lib/budgetStatuses'
import StatusBadge from '../StatusBadge'
import EmptyState from '../EmptyState'
import FinanceTable from '../table/FinanceTable'
import FilterChips from './FilterChips'
import { krw, usd } from './moneyFormat'
import {
  flattenRequestsToItems,
  filterByBudgetCode,
  searchItems,
  sortItems,
  type SortKey,
  type SortDirection
} from './budgetCodeItemSelectors'
import type { PaymentRequest } from '../../types'
import { DASHBOARD_PAGE_SIZE, LoadMoreButton } from './listPaging'
import { cn } from '../../lib/cn'

const PAGE_SIZE = DASHBOARD_PAGE_SIZE
const ALL_CODES = 'all'

interface Props {
  requests: PaymentRequest[]
  usdToKrwRate: number
}

type CodeFilter = number | 'all'

function SortableTh({
  label,
  sortKey,
  activeKey,
  direction,
  onSort,
  align
}: {
  label: string
  sortKey: SortKey
  activeKey: SortKey
  direction: SortDirection
  onSort: (key: SortKey) => void
  align?: 'right'
}) {
  const active = sortKey === activeKey
  return (
    <FinanceTable.Th
      size="compact"
      align={align}
      aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          'inline-flex items-center gap-1 select-none hover:text-finance-primary',
          active && 'text-finance-primary'
        )}
      >
        {label}
        {active && <span aria-hidden>{direction === 'asc' ? '▲' : '▼'}</span>}
      </button>
    </FinanceTable.Th>
  )
}

function CodeTag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex w-fit items-center rounded border border-finance-border bg-finance-surface px-1.5 py-0.5 text-[11px] font-semibold text-finance-body">
      {children}
    </span>
  )
}

function RowAmount({ amountKrw, amountUsd }: { amountKrw: number; amountUsd: number }) {
  if (amountUsd > 0 && amountKrw === 0) return <>{usd(amountUsd)} USD</>
  return (
    <>
      {krw(amountKrw)}
      {amountUsd > 0 && (
        <div className="text-[11px] text-finance-muted">({usd(amountUsd)} USD)</div>
      )}
    </>
  )
}

export default function BudgetCodeItemList({ requests, usdToKrwRate }: Props) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [codeFilter, setCodeFilter] = useState<CodeFilter>(ALL_CODES)
  const [search, setSearch] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('date')
  const [sortDir, setSortDir] = useState<SortDirection>('desc')
  const [visible, setVisible] = useState(PAGE_SIZE)

  const allRows = useMemo(
    () => flattenRequestsToItems(requests, usdToKrwRate, BUDGET_COUNTED_STATUSES),
    [requests, usdToKrwRate]
  )

  const filtered = useMemo(() => {
    const byCode = filterByBudgetCode(allRows, codeFilter)
    const bySearch = searchItems(byCode, search)
    return sortItems(bySearch, sortKey, sortDir)
  }, [allRows, codeFilter, search, sortKey, sortDir])

  const onSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc')
    } else {
      setSortKey(key)
      setSortDir(key === 'submitterName' ? 'asc' : 'desc')
    }
    setVisible(PAGE_SIZE)
  }

  const visibleRows = filtered.slice(0, visible)
  const hasMore = filtered.length > visibleRows.length
  const sortProps = { activeKey: sortKey, direction: sortDir, onSort }

  return (
    <section className="finance-panel mb-6 rounded-lg p-4">
      <h3 className="mb-3 text-sm font-semibold text-finance-primary">
        {t('dashboard.budgetCodeItemList.title')}
      </h3>

      <FilterChips
        ariaLabel={t('dashboard.byBudgetCode')}
        value={String(codeFilter)}
        onChange={(v) => {
          setCodeFilter(v === ALL_CODES ? ALL_CODES : Number(v))
          setVisible(PAGE_SIZE)
        }}
        options={[
          { value: ALL_CODES, label: t('dashboard.budgetCodeItemList.filterAll') },
          ...UNIQUE_BUDGET_CODES.map((code) => ({
            value: String(code),
            label: `${code} · ${t(`budgetCode.${code}`)}`
          }))
        ]}
      />

      <TextField
        size="sm"
        fullWidth
        type="search"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value)
          setVisible(PAGE_SIZE)
        }}
        placeholder={t('dashboard.budgetCodeItemList.searchPlaceholder')}
        aria-label={t('dashboard.budgetCodeItemList.searchPlaceholder')}
      />

      <div className="mt-3">
        {allRows.length === 0 ? (
          <EmptyState title={t('common.noData')} />
        ) : filtered.length === 0 ? (
          <EmptyState title={t('dashboard.budgetCodeItemList.emptyForFilter')} />
        ) : (
          <>
            <div className="hidden lg:block">
              <FinanceTable variant="embedded" minWidthClassName="min-w-[760px]">
                <FinanceTable.Head>
                  <tr>
                    <SortableTh
                      label={t('dashboard.budgetCodeItemList.columns.date')}
                      sortKey="date"
                      {...sortProps}
                    />
                    <SortableTh
                      label={t('dashboard.budgetCodeItemList.columns.submitter')}
                      sortKey="submitterName"
                      {...sortProps}
                    />
                    <FinanceTable.Th size="compact">
                      {t('dashboard.budgetCodeItemList.columns.committee')}
                    </FinanceTable.Th>
                    <FinanceTable.Th size="compact">
                      {t('dashboard.budgetCodeItemList.columns.code')}
                    </FinanceTable.Th>
                    <FinanceTable.Th size="compact">
                      {t('dashboard.budgetCodeItemList.columns.description')}
                    </FinanceTable.Th>
                    <SortableTh
                      label={t('dashboard.budgetCodeItemList.columns.amount')}
                      sortKey="amountKrw"
                      align="right"
                      {...sortProps}
                    />
                    <FinanceTable.Th size="compact">
                      {t('dashboard.budgetCodeItemList.columns.status')}
                    </FinanceTable.Th>
                  </tr>
                </FinanceTable.Head>
                <FinanceTable.Body>
                  {visibleRows.map((row) => (
                    <FinanceTable.Row
                      key={`${row.requestId}__${row.itemIndex}`}
                      className="cursor-pointer"
                      onClick={() => navigate(`/request/${row.requestId}`)}
                    >
                      <FinanceTable.Td size="compact" className="whitespace-nowrap align-top">
                        {row.date}
                      </FinanceTable.Td>
                      <FinanceTable.Td size="compact" className="align-top">
                        {row.submitterName}
                      </FinanceTable.Td>
                      <FinanceTable.Td size="compact" className="whitespace-nowrap align-top">
                        {t(`committee.${row.committee}`)}
                      </FinanceTable.Td>
                      <FinanceTable.Td size="compact" className="align-top">
                        <div className="flex flex-col gap-0.5">
                          <CodeTag>
                            {row.budgetCode} · {t(`budgetCode.${row.budgetCode}`)}
                          </CodeTag>
                          {row.budgetDescKey && (
                            <span className="text-[11px] text-finance-muted">
                              {t(`budgetCode.items.${row.budgetDescKey}`)}
                            </span>
                          )}
                        </div>
                      </FinanceTable.Td>
                      <FinanceTable.Td
                        size="compact"
                        className="max-w-xs truncate align-top"
                        title={row.description}
                      >
                        {row.description}
                      </FinanceTable.Td>
                      <FinanceTable.Td
                        size="compact"
                        align="right"
                        className="whitespace-nowrap align-top tabular-nums"
                      >
                        <RowAmount amountKrw={row.amountKrw} amountUsd={row.amountUsd} />
                      </FinanceTable.Td>
                      <FinanceTable.Td size="compact" className="align-top">
                        <StatusBadge status={row.status} />
                      </FinanceTable.Td>
                    </FinanceTable.Row>
                  ))}
                </FinanceTable.Body>
              </FinanceTable>
            </div>

            <ul className="divide-y divide-finance-border-soft border-y border-finance-border-soft lg:hidden">
              {visibleRows.map((row) => (
                <li key={`${row.requestId}__${row.itemIndex}`}>
                  <Link to={`/request/${row.requestId}`} className="block py-2.5">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-finance-muted">
                        {row.date} · {row.submitterName}
                      </span>
                      <StatusBadge status={row.status} />
                    </div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <CodeTag>
                        {row.budgetCode} · {t(`budgetCode.${row.budgetCode}`)}
                      </CodeTag>
                      <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
                        {row.amountUsd > 0 && row.amountKrw === 0
                          ? `${usd(row.amountUsd)} USD`
                          : krw(row.amountKrw)}
                      </span>
                    </div>
                    <p className="truncate text-xs text-finance-muted">{row.description}</p>
                  </Link>
                </li>
              ))}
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
    </section>
  )
}
