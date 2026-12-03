import { useTranslation } from 'react-i18next'
import type { RequestItem } from '../../../types'
import FinanceTable from '../../table/FinanceTable'
import { formatTotals, getItemCurrency } from '../../../lib/currency'

function summarizeByBudgetCode(items: RequestItem[]) {
  const byCode = new Map<number, { totalKrw: number; totalUsd: number }>()
  for (const item of items) {
    const entry = byCode.get(item.budgetCode) || { totalKrw: 0, totalUsd: 0 }
    if (getItemCurrency(item) === 'USD') entry.totalUsd += item.amount
    else entry.totalKrw += item.amount
    byCode.set(item.budgetCode, entry)
  }
  return [...byCode.entries()].sort((a, b) => a[0] - b[0])
}

interface Props {
  items: RequestItem[]
  totalAmount: number
  totalAmountUsd: number
}

export default function BudgetCodeSummaryTable({ items, totalAmount, totalAmountUsd }: Props) {
  const { t } = useTranslation()
  return (
    <section className="mb-6">
      <h3 className="mb-2 text-sm font-semibold text-finance-primary">
        {t('settlement.budgetSummary')}
      </h3>
      <FinanceTable variant="embedded">
        <FinanceTable.Head tone="soft">
          <tr>
            <FinanceTable.Th size="compact">{t('field.budgetCode')}</FinanceTable.Th>
            <FinanceTable.Th size="compact">{t('field.comments')}</FinanceTable.Th>
            <FinanceTable.Th size="compact" align="right">
              {t('field.totalAmount')}
            </FinanceTable.Th>
          </tr>
        </FinanceTable.Head>
        <FinanceTable.Body>
          {summarizeByBudgetCode(items).map(([code, { totalKrw, totalUsd }]) => (
            <FinanceTable.Row key={code} hover={false}>
              <FinanceTable.Td size="compact">{code}</FinanceTable.Td>
              <FinanceTable.Td size="compact" className="text-finance-muted">
                {t(`budgetCode.${code}`)}
              </FinanceTable.Td>
              <FinanceTable.Td size="compact" align="right" className="font-medium tabular-nums">
                {formatTotals(totalKrw, totalUsd)}
              </FinanceTable.Td>
            </FinanceTable.Row>
          ))}
        </FinanceTable.Body>
        <FinanceTable.Footer tone="soft">
          <tr>
            <FinanceTable.Td size="compact" colSpan={2} align="right" className="font-semibold">
              {t('field.totalAmount')}
            </FinanceTable.Td>
            <FinanceTable.Td size="compact" align="right" className="font-bold tabular-nums">
              {formatTotals(totalAmount, totalAmountUsd)}
            </FinanceTable.Td>
          </tr>
        </FinanceTable.Footer>
      </FinanceTable>
    </section>
  )
}
