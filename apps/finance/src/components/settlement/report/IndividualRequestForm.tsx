import { useTranslation } from 'react-i18next'
import type { Currency, PaymentRequest } from '../../../types'
import type { ReceiptSizeToggle } from '../../../hooks/useReceiptSizeToggle'
import InfoGrid from '../../InfoGrid'
import ItemsTable from '../../ItemsTable'
import ReceiptGallery from '../../ReceiptGallery'
import SignatureBlock from './SignatureBlock'
import { formatTotals, sumByCurrency } from '../../../lib/currency'
import { itemsForCurrency } from '../../../lib/settlementBuilder'

interface Props {
  request: PaymentRequest
  index: number
  currency: Currency | undefined
  isCorporateCard: boolean
  requesterSignature: string | null | undefined
  receiptSizeToggle: ReceiptSizeToggle
}

export default function IndividualRequestForm({
  request: req,
  index,
  currency,
  isCorporateCard,
  requesterSignature,
  receiptSizeToggle
}: Props) {
  const { t } = useTranslation()
  const items = itemsForCurrency(req.items, currency)
  const totals = sumByCurrency(items)

  return (
    <section className="mb-6 rounded-lg border border-finance-border p-3 sm:p-4">
      <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-sm font-bold text-finance-text">
          <span className="mr-1 text-finance-primary">#{index + 1}</span>
          {t('settlement.individualForm')} — {req.payee}
        </h3>
        <span className="text-xs tabular-nums text-finance-muted">
          {formatTotals(totals.krw, totals.usd)}
        </span>
      </div>

      <InfoGrid
        className="mb-3"
        items={[
          { label: t('field.phone'), value: req.phone },
          { label: t('field.session'), value: req.session },
          ...(!isCorporateCard
            ? [{ label: t('field.bankAndAccount'), value: `${req.bankName} ${req.bankAccount}` }]
            : []),
          { label: t('committee.label'), value: t(`committee.${req.committee}`) },
          { label: t('field.approvedBy'), value: req.approvedBy?.name || '-' }
        ]}
      />

      <ItemsTable items={items} totalAmount={totals.krw} totalAmountUsd={totals.usd} />

      <div className="mt-4 flex items-end justify-between gap-4 border-t border-finance-border pt-4">
        <SignatureBlock
          label={t('field.requestedBy')}
          signature={requesterSignature}
          signatureAlt="signature"
          name={req.payee}
        />
        <SignatureBlock
          label={t('field.approvedBy')}
          signature={req.approvalSignature}
          signatureAlt="signature"
          name={req.approvedBy?.name}
          centered
        />
      </div>

      <ReceiptGallery receipts={req.receipts} {...receiptSizeToggle} />
    </section>
  )
}
