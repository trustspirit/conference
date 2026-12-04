import { Button } from 'trust-ui-react'
import { useTranslation } from 'react-i18next'
import { PaymentRequest } from '../../types'
import ProcessingOverlay from '../ProcessingOverlay'
import { formatTotals } from '../../lib/currency'
import DecisionBar, { DecisionBarSpacer } from '../DecisionBar'

interface Props {
  groupedByPayee: Record<string, PaymentRequest[]>
  reviewedCount: number
  rejectedCount: number
  includedTotal: number
  includedTotalUsd?: number
  processing: boolean
  onSettle: () => void
  onBack: () => void
}

export default function SettlementSummary({
  groupedByPayee,
  reviewedCount,
  rejectedCount,
  includedTotal,
  includedTotalUsd = 0,
  processing,
  onSettle,
  onBack
}: Props) {
  const { t } = useTranslation()

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="finance-page-title mb-6">{t('settlement.reviewSummary')}</h1>

      <DecisionBar
        leading={
          <p className="tabular-nums">
            {t('settlement.includedCount', { count: reviewedCount })} ·{' '}
            {t('settlement.rejectedCount', { count: rejectedCount })} ·{' '}
            <span className="font-semibold">{formatTotals(includedTotal, includedTotalUsd)}</span>
          </p>
        }
      >
        <Button shape="pill" variant="outline" onClick={onBack} disabled={processing}>
          {t('common.backToList')}
        </Button>
        <Button
          shape="pill"
          variant="primary"
          onClick={onSettle}
          disabled={reviewedCount === 0}
          loading={processing}
        >
          {t('settlement.finalSettle')}
        </Button>
      </DecisionBar>

      <div className="finance-panel rounded-lg p-4 mb-6 space-y-4 sm:p-6">
        <div className="flex flex-col gap-1 text-sm sm:flex-row sm:justify-between">
          <span className="font-medium text-finance-accent">
            {t('settlement.includedCount', { count: reviewedCount })}
          </span>
          <span className="font-medium text-finance-danger">
            {t('settlement.rejectedCount', { count: rejectedCount })}
          </span>
        </div>
        <div className="text-left text-lg font-bold tabular-nums text-finance-text sm:text-right">
          {t('field.totalAmount')}: {formatTotals(includedTotal, includedTotalUsd)}
        </div>

        {Object.entries(groupedByPayee).map(([key, reqs]) => {
          const first = reqs[0]
          const subtotalKrw = reqs.reduce((sum, r) => sum + r.totalAmount, 0)
          const subtotalUsd = reqs.reduce((sum, r) => sum + (r.totalAmountUsd || 0), 0)
          return (
            <div key={key} className="border-t border-finance-border pt-4">
              <div className="flex flex-col gap-1 mb-2 sm:flex-row sm:items-baseline sm:justify-between">
                <h3 className="text-sm font-medium text-finance-primary">
                  {first.payee}
                  {!first.isCorporateCard && (
                    <span className="ml-2 text-xs font-normal text-finance-muted">
                      {first.bankName} {first.bankAccount}
                    </span>
                  )}
                </h3>
                <span className="text-sm font-semibold tabular-nums">
                  {formatTotals(subtotalKrw, subtotalUsd)}
                </span>
              </div>
              <ul className="text-sm text-finance-muted space-y-0.5 pl-2">
                {reqs.map((r) => (
                  <li key={r.id} className="flex justify-between gap-3">
                    <span className="min-w-0">
                      {r.date} — {t('form.itemCount', { count: r.items.length })}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatTotals(r.totalAmount, r.totalAmountUsd || 0)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>

      <DecisionBarSpacer />

      <ProcessingOverlay open={processing} text={t('common.processingMessage')} />
    </div>
  )
}
