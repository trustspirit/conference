import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from 'trust-ui-react'
import { useOwnResubmission } from '../../hooks/queries/useRequests'
import type { PaymentRequest } from '../../types'
import { RESUBMITTABLE_STATUSES } from '../../lib/roles'

interface Props {
  request: PaymentRequest
  uid: string | undefined
  cancelPending: boolean
  onCancel: () => void
}

/** What the requester can do with their own request: withdraw it while pending, or resubmit once closed. */
export default function RequesterActions({ request, uid, cancelPending, onCancel }: Props) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const isOwner = !!uid && uid === request.requestedBy.uid
  const isClosed = RESUBMITTABLE_STATUSES.includes(request.status)
  const { data: ownResubmissionId, isLoading: resubmissionLoading } = useOwnResubmission(
    isOwner && isClosed ? request.id : undefined,
    uid
  )

  if (isOwner && isClosed) {
    return (
      <div className="mb-6 flex flex-col gap-3 rounded-lg border border-finance-border bg-finance-primary-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-sm text-finance-primary">
          {t(
            request.status === 'cancelled'
              ? 'approval.resubmitCancelledHint'
              : 'approval.resubmitRejectedHint'
          )}
        </span>
        {ownResubmissionId ? (
          <Link
            to={`/request/${ownResubmissionId}`}
            className="text-sm font-semibold text-finance-primary underline underline-offset-2"
          >
            {t('approval.viewResubmission')}
          </Link>
        ) : (
          <Button
            shape="pill"
            variant="primary"
            loading={resubmissionLoading}
            onClick={() => navigate(`/request/resubmit/${request.id}`)}
          >
            {t('approval.resubmit')}
          </Button>
        )}
      </div>
    )
  }

  if (isOwner && request.status === 'pending') {
    return (
      <div className="mb-6 flex flex-col gap-3 rounded-lg border border-finance-border bg-finance-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-sm text-finance-muted">{t('approval.cancelHint')}</span>
        <Button shape="pill" variant="danger" onClick={onCancel} loading={cancelPending}>
          {t('approval.cancelRequest')}
        </Button>
      </div>
    )
  }

  return null
}
