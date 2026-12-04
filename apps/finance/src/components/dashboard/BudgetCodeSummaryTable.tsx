import { useTranslation } from 'react-i18next'
import { UNIQUE_BUDGET_CODES } from '../../constants/budgetCodes'
import FinanceTable from '../table/FinanceTable'
import { krw } from './moneyFormat'

interface Props {
  byBudgetCode: Record<number, { count: number; amount: number; approvedAmount: number }>
  budgetByCode: Record<number, number>
}

interface Row {
  budget: number
  count: number
  requested: number
  approved: number
}

function usageRate(row: Row) {
  return row.budget > 0 ? Math.round((row.approved / row.budget) * 100) : null
}

function FigureCells({ row }: { row: Row }) {
  const remaining = row.budget - row.approved
  const overTone = row.budget > 0 && remaining < 0 ? 'font-semibold text-finance-danger' : ''
  const rate = usageRate(row)
  const num = 'font-mono whitespace-nowrap tabular-nums'
  return (
    <>
      <FinanceTable.Td size="compact" align="right" className={num}>
        {krw(row.budget)}
      </FinanceTable.Td>
      <FinanceTable.Td size="compact" align="right" className={num}>
        {row.count}
      </FinanceTable.Td>
      <FinanceTable.Td size="compact" align="right" className={num}>
        {krw(row.requested)}
      </FinanceTable.Td>
      <FinanceTable.Td size="compact" align="right" className={num}>
        {krw(row.approved)}
      </FinanceTable.Td>
      <FinanceTable.Td size="compact" align="right" className={`${num} ${overTone}`}>
        {krw(remaining)}
      </FinanceTable.Td>
      <FinanceTable.Td size="compact" align="right" className={`${num} ${overTone}`}>
        {rate == null ? '-' : `${rate}%`}
      </FinanceTable.Td>
    </>
  )
}

function FigureCard({ label, row }: { label: string; row: Row }) {
  const { t } = useTranslation()
  const remaining = row.budget - row.approved
  const over = row.budget > 0 && remaining < 0
  const rate = usageRate(row)
  const figures = [
    ['budget', krw(row.budget)],
    ['count', row.count],
    ['requested', krw(row.requested)],
    ['approved', krw(row.approved)],
    ['remaining', krw(remaining)]
  ] as const
  return (
    <li className="py-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
        <span className="min-w-0 font-semibold">{label}</span>
        <span
          className={`shrink-0 font-mono tabular-nums ${over ? 'font-semibold text-finance-danger' : ''}`}
        >
          <span className="mr-1 font-sans text-xs font-normal text-finance-muted">
            {t('archive.codeTable.rate')}
          </span>
          {rate == null ? '-' : `${rate}%`}
        </span>
      </div>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-x-4 gap-y-1 text-xs">
        {figures.map(([key, value]) => (
          <div key={key} className="flex justify-between gap-2">
            <dt className="text-finance-muted">{t(`archive.codeTable.${key}`)}</dt>
            <dd
              className={`whitespace-nowrap font-mono tabular-nums ${key === 'remaining' && over ? 'font-semibold text-finance-danger' : ''}`}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </li>
  )
}

/** 예산 코드별 예산/신청/승인/잔액을 표로 보여준다. 저장된 통계만 사용하므로 원본 신청서가 없어도 동작한다. */
export default function BudgetCodeSummaryTable({ byBudgetCode, budgetByCode }: Props) {
  const { t } = useTranslation()

  const rows = UNIQUE_BUDGET_CODES.map((code) => {
    const d = byBudgetCode[code] ?? { count: 0, amount: 0, approvedAmount: 0 }
    return {
      code,
      budget: budgetByCode[code] ?? 0,
      count: d.count,
      requested: d.amount,
      approved: d.approvedAmount
    }
  }).filter((r) => r.count > 0 || r.budget > 0)

  if (rows.length === 0) return null

  const total = rows.reduce<Row>(
    (acc, r) => ({
      budget: acc.budget + r.budget,
      count: acc.count + r.count,
      requested: acc.requested + r.requested,
      approved: acc.approved + r.approved
    }),
    { budget: 0, count: 0, requested: 0, approved: 0 }
  )

  return (
    <section className="finance-panel mb-6 rounded-lg p-4">
      <h3 className="mb-3 text-sm font-semibold text-finance-primary">
        {t('archive.codeTable.title')}
      </h3>
      <div className="hidden sm:block">
        <FinanceTable variant="embedded" minWidthClassName="min-w-[640px]">
          <FinanceTable.Head>
            <tr>
              <FinanceTable.Th size="compact">{t('archive.codeTable.code')}</FinanceTable.Th>
              {(['budget', 'count', 'requested', 'approved', 'remaining', 'rate'] as const).map(
                (key) => (
                  <FinanceTable.Th
                    key={key}
                    size="compact"
                    align="right"
                    className="whitespace-nowrap"
                  >
                    {t(`archive.codeTable.${key}`)}
                  </FinanceTable.Th>
                )
              )}
            </tr>
          </FinanceTable.Head>
          <FinanceTable.Body>
            {rows.map((r) => (
              <FinanceTable.Row key={r.code} hover={false}>
                <FinanceTable.Td size="compact">{t(`budgetCode.${r.code}`)}</FinanceTable.Td>
                <FigureCells row={r} />
              </FinanceTable.Row>
            ))}
          </FinanceTable.Body>
          <FinanceTable.Footer>
            <tr className="font-semibold">
              <FinanceTable.Td size="compact">{t('archive.codeTable.total')}</FinanceTable.Td>
              <FigureCells row={total} />
            </tr>
          </FinanceTable.Footer>
        </FinanceTable>
      </div>

      <ul className="divide-y divide-finance-border-soft border-y border-finance-border-soft sm:hidden">
        {rows.map((r) => (
          <FigureCard key={r.code} label={t(`budgetCode.${r.code}`)} row={r} />
        ))}
        <FigureCard label={t('archive.codeTable.total')} row={total} />
      </ul>
    </section>
  )
}
