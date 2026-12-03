import { useTranslation } from 'react-i18next'
import { RequestItem } from '../types'
import FinanceTable from './table/FinanceTable'
import { formatAmount, formatTotals, getItemCurrency, sumByCurrency } from '../lib/currency'

interface Props {
  items: RequestItem[]
  totalAmount: number
  /** Falls back to the sum of the USD items when omitted. */
  totalAmountUsd?: number
}

export default function ItemsTable({ items, totalAmount, totalAmountUsd }: Props) {
  const derived = sumByCurrency(items)
  const usdTotal = totalAmountUsd ?? derived.usd
  const { t } = useTranslation()

  return (
    <FinanceTable variant="embedded" wrapperClassName="mb-6">
      <FinanceTable.Head>
        <tr>
          <FinanceTable.Th size="compact" className="hidden sm:table-cell">
            #
          </FinanceTable.Th>
          <FinanceTable.Th size="compact">{t('field.comments')}</FinanceTable.Th>
          <FinanceTable.Th size="compact" className="hidden sm:table-cell">
            {t('field.budgetCode')}
          </FinanceTable.Th>
          <FinanceTable.Th size="compact" align="right">
            {t('field.totalAmount')}
          </FinanceTable.Th>
        </tr>
      </FinanceTable.Head>
      <FinanceTable.Body>
        {items.map((item, i) => (
          <FinanceTable.Row key={i} hover={false}>
            <FinanceTable.Td size="compact" className="hidden align-top sm:table-cell">
              {i + 1}
            </FinanceTable.Td>
            <FinanceTable.Td size="compact">
              <div>{item.description}</div>
              <div className="mt-0.5 text-xs text-finance-muted sm:hidden">
                {item.budgetCode} {t(`budgetCode.${item.budgetCode}`)}
              </div>
              {item.transportDetail && (
                <div className="mt-1 text-xs text-finance-primary bg-finance-primary-surface rounded px-2 py-1.5 space-y-0.5">
                  <div>
                    <span className="font-medium">{t('field.transportType')}:</span>{' '}
                    {item.transportDetail.transportType === 'car'
                      ? t('field.transportCar')
                      : t('field.transportPublic')}
                    {' · '}
                    <span className="font-medium">{t('field.tripType')}:</span>{' '}
                    {item.transportDetail.tripType === 'round'
                      ? t('field.tripRound')
                      : t('field.tripOneWay')}
                  </div>
                  <div>
                    {item.transportDetail.departure} → {item.transportDetail.destination}
                    {item.transportDetail.transportType === 'car' &&
                      item.transportDetail.distanceKm && (
                        <span> · {item.transportDetail.distanceKm}km</span>
                      )}
                  </div>
                  {item.transportDetail.routeMapImage?.url && (
                    <div className="mt-1.5">
                      <a
                        href={item.transportDetail.routeMapImage.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <img
                          src={item.transportDetail.routeMapImage.url}
                          alt={`${item.transportDetail.departure} → ${item.transportDetail.destination}`}
                          width={200}
                          height={120}
                          loading="lazy"
                          className="h-[120px] w-[200px] max-w-full rounded border border-finance-border bg-finance-surface object-contain"
                        />
                      </a>
                    </div>
                  )}
                </div>
              )}
            </FinanceTable.Td>
            <FinanceTable.Td size="compact" className="hidden align-top sm:table-cell">
              {item.budgetCode}
              <span className="ml-1 text-xs text-finance-muted">
                {t(`budgetCode.${item.budgetCode}`)}
              </span>
            </FinanceTable.Td>
            <FinanceTable.Td size="compact" align="right" className="whitespace-nowrap align-top">
              {formatAmount(item.amount, getItemCurrency(item))}
            </FinanceTable.Td>
          </FinanceTable.Row>
        ))}
      </FinanceTable.Body>
      <FinanceTable.Footer className="font-medium">
        <tr>
          <FinanceTable.Td size="compact" colSpan={2} className="hidden sm:table-cell" />
          <FinanceTable.Td size="compact" align="right">
            {t('field.totalAmount')}
          </FinanceTable.Td>
          <FinanceTable.Td size="compact" align="right" className="whitespace-nowrap">
            {formatTotals(totalAmount, usdTotal)}
          </FinanceTable.Td>
        </tr>
      </FinanceTable.Footer>
    </FinanceTable>
  )
}
