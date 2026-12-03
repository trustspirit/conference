import { useTranslation } from 'react-i18next'
import type { Settlement } from '../../../types'
import FinanceTable from '../../table/FinanceTable'
import { formatTotals } from '../../../lib/currency'

interface Props {
  settlements: Settlement[]
  isCorporateCard: boolean
  totalAmount: number
  totalAmountUsd: number
}

export default function PayeeSummaryTable({
  settlements,
  isCorporateCard,
  totalAmount,
  totalAmountUsd
}: Props) {
  const { t } = useTranslation()
  return (
    <section className="mb-6">
      <h3 className="mb-2 text-sm font-semibold text-finance-primary">
        {t('settlement.payeeSummary')}
      </h3>
      <FinanceTable variant="embedded">
        <FinanceTable.Head tone="soft">
          <tr>
            <FinanceTable.Th size="compact">#</FinanceTable.Th>
            <FinanceTable.Th size="compact">{t('field.payee')}</FinanceTable.Th>
            {!isCorporateCard && (
              <>
                <FinanceTable.Th size="compact">{t('field.bank')}</FinanceTable.Th>
                <FinanceTable.Th size="compact">{t('field.bankAccount')}</FinanceTable.Th>
              </>
            )}
            <FinanceTable.Th size="compact" align="right">
              {t('field.totalAmount')}
            </FinanceTable.Th>
          </tr>
        </FinanceTable.Head>
        <FinanceTable.Body>
          {settlements.map((s, i) => (
            <FinanceTable.Row key={s.id} hover={false}>
              <FinanceTable.Td size="compact" className="text-finance-muted">
                {i + 1}
              </FinanceTable.Td>
              <FinanceTable.Td size="compact">{s.payee}</FinanceTable.Td>
              {!isCorporateCard && (
                <>
                  <FinanceTable.Td size="compact" className="text-finance-muted">
                    {s.bankName}
                  </FinanceTable.Td>
                  <FinanceTable.Td size="compact" className="text-finance-muted">
                    {s.bankAccount}
                  </FinanceTable.Td>
                </>
              )}
              <FinanceTable.Td size="compact" align="right" className="font-medium tabular-nums">
                {formatTotals(s.totalAmount, s.totalAmountUsd || 0)}
              </FinanceTable.Td>
            </FinanceTable.Row>
          ))}
        </FinanceTable.Body>
        <FinanceTable.Footer tone="soft">
          <tr>
            <FinanceTable.Td
              size="compact"
              colSpan={isCorporateCard ? 2 : 4}
              align="right"
              className="font-semibold"
            >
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
