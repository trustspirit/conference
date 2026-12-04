import { TextField } from 'trust-ui-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { UNIQUE_BUDGET_CODES } from '../../constants/budgetCodes'
import type { ArchivedSummaryItem } from '../../hooks/queries/useProjects'
import StatusBadge from '../StatusBadge'
import EmptyState from '../EmptyState'
import FinanceTable from '../table/FinanceTable'
import FilterChips from './FilterChips'
import { krw, usd } from './moneyFormat'
import { DASHBOARD_PAGE_SIZE, LoadMoreButton } from './listPaging'
import type { RequestStatus } from '../../types'

const ALL_CODES = 'all'

interface Props {
  items: ArchivedSummaryItem[]
  truncated?: boolean
  usdToKrwRate: number
}

/** 보존된 리포트의 코드별 상세 목록. 제출자·영수증 없이 지출 목적(품목 설명) 중심으로 보여준다. */
export default function ArchivedItemList({ items, truncated, usdToKrwRate }: Props) {
  const { t } = useTranslation()
  const [code, setCode] = useState<number | 'all'>(ALL_CODES)
  const [search, setSearch] = useState('')
  const [visible, setVisible] = useState(DASHBOARD_PAGE_SIZE)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter(
      (i) =>
        (code === ALL_CODES || i.budgetCode === code) &&
        (!q || (i.description ?? '').toLowerCase().includes(q))
    )
  }, [items, code, search])

  const rows = filtered.slice(0, visible)

  const renderAmount = (i: ArchivedSummaryItem) => {
    if (i.currency !== 'USD') return krw(i.amount)
    const usdLabel = `${usd(i.amount)} USD`
    return usdToKrwRate > 0 ? `${krw(Math.round(i.amount * usdToKrwRate))} (${usdLabel})` : usdLabel
  }

  return (
    <section className="finance-panel mb-6 rounded-lg p-4">
      <h3 className="mb-3 text-sm font-semibold text-finance-primary">
        {t('archive.itemList.title')}
      </h3>
      <FilterChips
        ariaLabel={t('archive.itemList.code')}
        value={String(code)}
        onChange={(v) => {
          setCode(v === ALL_CODES ? ALL_CODES : Number(v))
          setVisible(DASHBOARD_PAGE_SIZE)
        }}
        options={[
          { value: ALL_CODES, label: t('dashboard.budgetCodeItemList.filterAll') },
          ...UNIQUE_BUDGET_CODES.map((c) => ({
            value: String(c),
            label: `${c} · ${t(`budgetCode.${c}`)}`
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
          setVisible(DASHBOARD_PAGE_SIZE)
        }}
        placeholder={t('archive.itemList.searchPlaceholder')}
        aria-label={t('archive.itemList.searchPlaceholder')}
      />

      <div className="mt-3">
        {filtered.length === 0 ? (
          <EmptyState title={t('common.noData')} />
        ) : (
          <>
            <div className="hidden sm:block">
              <FinanceTable variant="embedded" minWidthClassName="min-w-[640px]">
                <FinanceTable.Head>
                  <tr>
                    <FinanceTable.Th size="compact">{t('archive.itemList.date')}</FinanceTable.Th>
                    <FinanceTable.Th size="compact">
                      {t('archive.itemList.committee')}
                    </FinanceTable.Th>
                    <FinanceTable.Th size="compact">{t('archive.itemList.code')}</FinanceTable.Th>
                    <FinanceTable.Th size="compact">
                      {t('archive.itemList.purpose')}
                    </FinanceTable.Th>
                    <FinanceTable.Th size="compact" align="right">
                      {t('archive.itemList.amount')}
                    </FinanceTable.Th>
                    <FinanceTable.Th size="compact">{t('archive.itemList.status')}</FinanceTable.Th>
                  </tr>
                </FinanceTable.Head>
                <FinanceTable.Body>
                  {rows.map((i, idx) => (
                    <FinanceTable.Row key={idx} hover={false} className="align-top">
                      <FinanceTable.Td size="compact" className="whitespace-nowrap">
                        {i.date}
                      </FinanceTable.Td>
                      <FinanceTable.Td size="compact" className="whitespace-nowrap">
                        {t(`committee.${i.committee}`)}
                      </FinanceTable.Td>
                      <FinanceTable.Td size="compact">
                        <div className="text-xs font-semibold">
                          {i.budgetCode} · {t(`budgetCode.${i.budgetCode}`)}
                        </div>
                        {i.budgetDescKey && (
                          <div className="text-[11px] text-finance-muted">
                            {t(`budgetCode.items.${i.budgetDescKey}`)}
                          </div>
                        )}
                      </FinanceTable.Td>
                      <FinanceTable.Td size="compact" className="min-w-[12rem]">
                        {i.description}
                      </FinanceTable.Td>
                      <FinanceTable.Td
                        size="compact"
                        align="right"
                        className="whitespace-nowrap font-mono tabular-nums"
                      >
                        {renderAmount(i)}
                      </FinanceTable.Td>
                      <FinanceTable.Td size="compact">
                        <StatusBadge status={i.status as RequestStatus} />
                      </FinanceTable.Td>
                    </FinanceTable.Row>
                  ))}
                </FinanceTable.Body>
              </FinanceTable>
            </div>

            <ul className="divide-y divide-finance-border-soft border-y border-finance-border-soft sm:hidden">
              {rows.map((i, idx) => (
                <li key={idx} className="py-2.5">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-finance-muted">
                      {i.date} · {t(`committee.${i.committee}`)}
                    </span>
                    <StatusBadge status={i.status as RequestStatus} />
                  </div>
                  <div className="mb-1 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">
                        {i.budgetCode} · {t(`budgetCode.${i.budgetCode}`)}
                      </div>
                      {i.budgetDescKey && (
                        <div className="text-[11px] text-finance-muted">
                          {t(`budgetCode.items.${i.budgetDescKey}`)}
                        </div>
                      )}
                    </div>
                    <span className="text-right font-mono text-sm font-semibold tabular-nums">
                      {renderAmount(i)}
                    </span>
                  </div>
                  <p className="text-xs text-finance-muted">{i.description}</p>
                </li>
              ))}
            </ul>

            {filtered.length > rows.length && (
              <LoadMoreButton
                remaining={filtered.length - rows.length}
                onClick={() => setVisible((v) => v + DASHBOARD_PAGE_SIZE)}
              />
            )}
          </>
        )}
      </div>
      {truncated && (
        <p className="mt-3 text-xs text-finance-muted">{t('archive.itemList.truncated')}</p>
      )}
    </section>
  )
}
