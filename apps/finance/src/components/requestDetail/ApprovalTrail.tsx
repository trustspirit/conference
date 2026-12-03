import { useTranslation } from 'react-i18next'
import InfoGrid from '../InfoGrid'
import type { PaymentRequest } from '../../types'

type Person = { name: string; email: string } | null | undefined

const describe = (person: Person) => (person ? `${person.name} (${person.email})` : '-')

function SignatureSlot({ label, src }: { label: string; src: string | null | undefined }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-medium text-finance-body">{label}</h3>
      {src ? (
        <div className="inline-flex h-24 items-center rounded border border-finance-border bg-finance-surface p-2">
          <img src={src} alt={label} className="max-h-20" />
        </div>
      ) : (
        <span className="text-sm text-finance-muted">-</span>
      )}
    </div>
  )
}

/** Everyone who signed off on the request, with their signatures. */
export default function ApprovalTrail({
  request,
  requesterSignature
}: {
  request: PaymentRequest
  requesterSignature: string | undefined
}) {
  const { t } = useTranslation()
  const requestedBySignature = request.requestedBySignature || requesterSignature

  return (
    <>
      <InfoGrid
        className="border-t border-finance-border pt-4"
        items={[
          { label: t('field.requestedBy'), value: describe(request.requestedBy) },
          ...(request.reviewedBy
            ? [{ label: t('approval.reviewedBy'), value: describe(request.reviewedBy) }]
            : []),
          request.rejectedBy
            ? { label: t('approval.rejectedBy'), value: describe(request.rejectedBy) }
            : { label: t('field.approvedBy'), value: describe(request.approvedBy) }
        ]}
      />

      {(requestedBySignature || request.approvalSignature) && (
        <div className="mt-4 grid grid-cols-1 gap-6 border-t border-finance-border pt-4 sm:grid-cols-2">
          <SignatureSlot label={t('field.requestedBy')} src={requestedBySignature} />
          <SignatureSlot label={t('approval.approvalSignature')} src={request.approvalSignature} />
        </div>
      )}
    </>
  )
}
