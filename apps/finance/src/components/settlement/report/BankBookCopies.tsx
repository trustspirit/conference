import { useTranslation } from 'react-i18next'
import type { AppUser, PaymentRequest, Settlement } from '../../../types'
import BankBookPreview from '../../BankBookPreview'
import { collectBankBooks } from '../../../lib/settlementReportModel'

interface Props {
  settlements: Settlement[]
  originalRequests: PaymentRequest[]
  payeeUsers: Map<string, AppUser> | undefined
}

export default function BankBookCopies({ settlements, originalRequests, payeeUsers }: Props) {
  const { t } = useTranslation()
  const bankBooks = collectBankBooks(settlements, originalRequests, payeeUsers)
  if (bankBooks.length === 0) return null

  return (
    <section className="mb-6">
      <h3 className="mb-2 text-sm font-semibold text-finance-primary">{t('field.bankBook')}</h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {bankBooks.map((bb) => (
          <div key={bb.key} className="overflow-hidden rounded border border-finance-border">
            <BankBookPreview
              url={bb.url}
              alt={bb.payee}
              maxHeight="max-h-60"
              className="w-full bg-finance-surface object-contain"
            />
            <p className="border-t border-finance-border bg-finance-surface px-2 py-1 text-xs text-finance-muted">
              {bb.payee}
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}
