import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Banner } from 'trust-ui-react'
import { useRequest } from '../../hooks/queries/useRequests'
import type { PaymentRequest } from '../../types'

/** Where this request came from (resubmission, corporate-card split) and why it was turned down. */
export default function RequestNotices({ request }: { request: PaymentRequest }) {
  const { t } = useTranslation()
  const { data: originalRequest } = useRequest(request.originalRequestId ?? undefined)
  const isRejected = request.status === 'rejected' || request.status === 'force_rejected'

  return (
    <>
      {request.originalRequestId && originalRequest && (
        <Banner
          className="mb-6"
          status="warning"
          title={t('approval.resubmitted')}
          description={
            originalRequest.rejectionReason
              ? `${t('approval.originalRejectionReason')}: ${originalRequest.rejectionReason}`
              : undefined
          }
          actions={
            <Link
              to={`/request/${request.originalRequestId}`}
              className="text-sm text-finance-primary hover:underline"
            >
              {t('approval.originalRequest')}
            </Link>
          }
        />
      )}

      {isRejected && request.rejectionReason && (
        <Banner
          className="mb-6"
          status="danger"
          title={t('approval.rejectionReason')}
          description={request.rejectionReason}
        />
      )}

      {request.splitFromRequestId && (
        <div className="mb-6 flex flex-wrap items-center gap-2 text-xs text-finance-muted">
          <span>{t('corporateCardSplit.splitFrom')}</span>
          <Link
            to={`/request/${request.splitFromRequestId}`}
            className="text-finance-primary hover:underline"
          >
            {t('corporateCardSplit.viewSource')}
          </Link>
        </div>
      )}
    </>
  )
}
