import { useTranslation } from 'react-i18next'
import type { AppUser, PaymentRequest, Settlement } from '../../../types'
import BankBookPreview from '../../BankBookPreview'

function collectBankBooks(
  settlements: Settlement[],
  originalRequests: PaymentRequest[],
  payeeUsers: Map<string, AppUser> | undefined
) {
  const bankBooks: { payee: string; url: string }[] = []
  const seenUids = new Set<string>()
  for (const s of settlements) {
    const uid = originalRequests.find((r) => s.requestIds.includes(r.id))?.requestedBy.uid
    if (uid && seenUids.has(uid)) continue
    if (uid) seenUids.add(uid)
    // 정산 시점 스냅샷 우선, 없으면 사용자 프로필 fallback
    const profile = uid ? payeeUsers?.get(uid) : undefined
    const url = s.bankBookUrl || profile?.bankBookUrl || profile?.bankBookDriveUrl
    if (url) bankBooks.push({ payee: s.payee, url })
  }
  return bankBooks
}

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
          <div key={bb.payee} className="overflow-hidden rounded border border-finance-border">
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
