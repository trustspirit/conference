import { useTranslation } from 'react-i18next'
import { Stepper } from 'trust-ui-react'
import { firestoreToDate } from '../lib/utils'
import type { PaymentRequest, RequestStatus } from '../types'

type Signoff = Pick<
  PaymentRequest,
  | 'requestedBy'
  | 'createdAt'
  | 'reviewedBy'
  | 'reviewedAt'
  | 'approvedBy'
  | 'approvedAt'
  | 'rejectedBy'
  | 'rejectedAt'
>

interface StatusProgressProps {
  status: RequestStatus
  /** When given, each finished step shows who signed it off and when. */
  signoff?: Signoff
}

const STATUS_STEP: Record<RequestStatus, number> = {
  cancelled: 0,
  pending: 1,
  reviewed: 2,
  approved: 3,
  settled: 4,
  // A rejection always marks the review step, whichever stage actually denied it:
  // the request was submitted and did not get past review. The rejection reason
  // says who turned it down.
  rejected: 1,
  force_rejected: 1
}

function formatStamp(value: unknown) {
  const date = firestoreToDate(value)
  if (date.getTime() === 0) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getMonth() + 1}/${date.getDate()} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function stamp(person: { name: string } | null | undefined, at: unknown) {
  if (!person) return undefined
  const when = formatStamp(at)
  return (
    <>
      <span className="block truncate">{person.name}</span>
      {when && <span className="block tabular-nums">{when}</span>}
    </>
  )
}

export default function StatusProgress({ status, signoff }: StatusProgressProps) {
  const { t } = useTranslation()
  const isRejected = status === 'rejected' || status === 'force_rejected'
  const isCancelled = status === 'cancelled'
  const activeStep = STATUS_STEP[status] ?? 0
  const failedStep = isRejected || isCancelled ? activeStep : -1
  const failedLabel = isCancelled ? t('statusStep.cancelled') : t('statusStep.rejected')

  const steps = [
    {
      key: 'submitted',
      label: t('statusStep.submitted'),
      description: signoff && stamp(signoff.requestedBy, signoff.createdAt)
    },
    {
      key: 'review',
      label: t('statusStep.review'),
      description:
        signoff &&
        (isRejected
          ? stamp(signoff.rejectedBy, signoff.rejectedAt)
          : stamp(signoff.reviewedBy, signoff.reviewedAt))
    },
    {
      key: 'approval',
      label: t('statusStep.approval'),
      description: signoff && !isRejected && stamp(signoff.approvedBy, signoff.approvedAt)
    },
    { key: 'settlement', label: t('statusStep.settlement'), description: undefined }
  ]

  return (
    <Stepper
      className="mb-6"
      activeStep={activeStep}
      label={t('statusStep.progressLabel')}
      completedLabel={t('statusStep.completed')}
      currentLabel={t('statusStep.current')}
      errorLabel={failedLabel}
      summaryLabel={(current, total) => `${current}/${total}`}
    >
      {steps.map((step, i) => (
        <Stepper.Step
          key={step.key}
          label={i === failedStep ? failedLabel : step.label}
          error={i === failedStep}
          description={step.description || undefined}
        />
      ))}
    </Stepper>
  )
}
