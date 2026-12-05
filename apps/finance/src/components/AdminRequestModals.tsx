import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox, TextArea } from 'trust-ui-react'
import ConfirmDialog from './ConfirmDialog'
import SignaturePad from './SignaturePad'
import BudgetWarningBanner from './BudgetWarningBanner'
import BankBookPreview from './BankBookPreview'
import { useMediaQuery } from '../hooks/useMediaQuery'

interface ApprovalModalProps {
  open: boolean
  onClose: () => void
  request: {
    payee: string
    bankName: string
    bankAccount: string
    isCorporateCard?: boolean
  } | null
  bankBookUrl: string | undefined
  budgetUsage: React.ComponentProps<typeof BudgetWarningBanner>['budgetUsage']
  savedSignature: string | undefined
  onConfirm: (signature: string) => void
  isPending: boolean
}

export function ApprovalModal({
  open,
  onClose,
  request,
  bankBookUrl,
  budgetUsage,
  savedSignature,
  onConfirm,
  isPending
}: ApprovalModalProps) {
  const { t } = useTranslation()
  const [signatureData, setSignatureData] = useState(savedSignature || '')
  const usingSaved = !!savedSignature && signatureData === savedSignature

  return (
    <ConfirmDialog
      size="md"
      open={open}
      onClose={onClose}
      isPending={isPending}
      title={t('approval.signTitle')}
      confirmLabel={t('approval.signAndApprove')}
      tone="primary"
      confirmDisabled={!signatureData}
      onConfirm={() => onConfirm(signatureData)}
    >
      {request && (
        <div className="mb-4 rounded-lg border border-finance-border bg-finance-surface p-3">
          <p className="mb-1 text-xs font-medium text-finance-muted">
            {t('field.payee')}: {request.payee}
          </p>
          {!request.isCorporateCard && (
            <>
              <p className="mb-2 text-xs text-finance-muted">
                {t('field.bankAndAccount')}: {request.bankName} {request.bankAccount}
              </p>
              {bankBookUrl ? (
                <a
                  href={bankBookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block h-48 w-64 max-w-full"
                >
                  <BankBookPreview
                    url={bankBookUrl}
                    alt={t('field.bankBook')}
                    maxHeight="max-h-48"
                    className="h-full w-full rounded border border-finance-border bg-white object-contain"
                  />
                </a>
              ) : (
                <p className="text-xs text-finance-muted">{t('settings.bankBookRequiredHint')}</p>
              )}
            </>
          )}
        </div>
      )}

      <BudgetWarningBanner budgetUsage={budgetUsage} className="mb-4" />

      <p className="mb-4 text-sm text-finance-muted">{t('approval.signDescription')}</p>

      {savedSignature && (
        <div className="mb-3">
          <Checkbox
            checked={usingSaved}
            onChange={(e) => setSignatureData(e.target.checked ? savedSignature : '')}
            label={t('approval.useSavedSignature')}
          />
          {usingSaved && (
            <div className="mt-2 flex h-28 items-center justify-center rounded border border-finance-border bg-finance-surface p-2">
              <img
                src={savedSignature}
                alt={t('approval.useSavedSignature')}
                className="max-h-24"
              />
            </div>
          )}
        </div>
      )}

      {signatureData !== savedSignature && (
        <SignaturePad initialData={signatureData} onChange={setSignatureData} />
      )}
    </ConfirmDialog>
  )
}

interface ReasonModalProps {
  open: boolean
  onClose: () => void
  onConfirm: (reason: string) => void
  isPending: boolean
}

function ReasonModal({
  open,
  onClose,
  onConfirm,
  isPending,
  title,
  description,
  placeholder,
  confirmLabel
}: ReasonModalProps & {
  title: string
  description: string
  placeholder: string
  confirmLabel: string
}) {
  const [reason, setReason] = useState('')
  // On touch devices the keyboard would open over the dialog before the reader sees it.
  const coarse = useMediaQuery('(pointer: coarse)')
  return (
    <ConfirmDialog
      size="md"
      open={open}
      onClose={onClose}
      isPending={isPending}
      title={title}
      confirmLabel={confirmLabel}
      tone="danger"
      confirmDisabled={!reason.trim()}
      onConfirm={() => onConfirm(reason)}
    >
      <p className="mb-4 text-sm text-finance-muted">{description}</p>
      <TextArea
        label={title}
        hideLabel
        value={reason}
        onValueChange={setReason}
        rows={4}
        placeholder={placeholder}
        fullWidth
        autoFocus={!coarse}
      />
    </ConfirmDialog>
  )
}

export function RejectionModal(props: ReasonModalProps) {
  const { t } = useTranslation()
  return (
    <ReasonModal
      {...props}
      title={t('approval.rejectTitle')}
      description={t('approval.rejectDescription')}
      placeholder={t('approval.rejectPlaceholder')}
      confirmLabel={t('approval.reject')}
    />
  )
}

export function ForceRejectionModal({
  description,
  ...props
}: ReasonModalProps & { description?: string }) {
  const { t } = useTranslation()
  return (
    <ReasonModal
      {...props}
      title={t('approval.forceRejectTitle')}
      description={description ?? t('approval.forceRejectDescription')}
      placeholder={t('approval.forceRejectPlaceholder')}
      confirmLabel={t('approval.forceReject')}
    />
  )
}

interface RollbackConfirmModalProps {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  isPending: boolean
  payee: string
}

export function RollbackConfirmModal({
  open,
  onClose,
  onConfirm,
  isPending,
  payee
}: RollbackConfirmModalProps) {
  const { t } = useTranslation()
  return (
    <ConfirmDialog
      size="md"
      open={open}
      onClose={onClose}
      isPending={isPending}
      title={t('admin.rollbackTitle')}
      confirmLabel={t('admin.rollbackConfirm')}
      tone="danger"
      onConfirm={onConfirm}
    >
      <div className="space-y-2 text-sm text-finance-muted">
        <p>{t('admin.rollbackWarning', { payee })}</p>
        <p>{t('admin.rollbackFieldsCleared')}</p>
      </div>
    </ConfirmDialog>
  )
}

interface DeleteConfirmModalProps {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  isPending: boolean
  payee: string
  receiptCount: number
  routeMapCount: number
  resubmissionCount: number
}

export function DeleteConfirmModal({
  open,
  onClose,
  onConfirm,
  isPending,
  payee,
  receiptCount,
  routeMapCount,
  resubmissionCount
}: DeleteConfirmModalProps) {
  const { t } = useTranslation()
  return (
    <ConfirmDialog
      size="md"
      open={open}
      onClose={onClose}
      isPending={isPending}
      title={t('admin.deleteTitle')}
      confirmLabel={t('admin.deleteConfirm')}
      tone="danger"
      onConfirm={onConfirm}
    >
      <div className="space-y-2 text-sm text-finance-muted">
        <p>{t('admin.deleteWarning', { payee })}</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>{t('admin.deleteReceiptCount', { count: receiptCount })}</li>
          <li>{t('admin.deleteRouteMapCount', { count: routeMapCount })}</li>
          <li>{t('admin.deleteResubmissionCount', { count: resubmissionCount })}</li>
        </ul>
        <p className="font-medium text-finance-danger">{t('admin.deleteIrreversible')}</p>
      </div>
    </ConfirmDialog>
  )
}
