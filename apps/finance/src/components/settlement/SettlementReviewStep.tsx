import { Button, Progress } from 'trust-ui-react'
import { useTranslation } from 'react-i18next'
import TextLink from '../TextLink'
import { PaymentRequest, AppUser } from '../../types'
import InfoGrid from '../InfoGrid'
import ItemsTable from '../ItemsTable'
import ReceiptGallery from '../ReceiptGallery'
import BankBookPreview from '../BankBookPreview'
import { ForceRejectionModal } from '../AdminRequestModals'
import ReviewChecklist from '../ReviewChecklist'
import { SETTLEMENT_CHECKLIST } from '../../constants/reviewChecklist'

interface Props {
  request: PaymentRequest
  requester: AppUser | null | undefined
  reviewIndex: number
  total: number
  rejectingRequestId: string | null
  forceRejectPending: boolean
  onInclude: () => void
  onReject: (id: string) => void
  onRejectConfirm: (reason: string) => void
  onRejectClose: () => void
  onBack: () => void
}

export default function SettlementReviewStep({
  request: req,
  requester,
  reviewIndex,
  total,
  rejectingRequestId,
  forceRejectPending,
  onInclude,
  onReject,
  onRejectConfirm,
  onRejectClose,
  onBack
}: Props) {
  const { t } = useTranslation()
  const bankBookUrl = req.isVendorRequest
    ? req.vendorBankBookUrl
    : requester?.bankBookUrl || requester?.bankBookDriveUrl

  return (
    <>
      <div className="sm:hidden mb-4 max-w-3xl mx-auto">
        <ReviewChecklist
          items={SETTLEMENT_CHECKLIST}
          stage="settlement"
          excludeKeys={req.isCorporateCard ? ['bankBookNameMatches', 'bankBookCorrect'] : undefined}
        />
      </div>

      <div className="flex gap-6 justify-center">
        <div className="flex-1 min-w-0 max-w-3xl">
          <div className="mb-3 flex items-center justify-between gap-2">
            <TextLink back onClick={onBack}>
              {t('settlement.backToSelect')}
            </TextLink>
            <span className="text-sm font-medium tabular-nums text-finance-muted">
              {t('settlement.reviewProgress', { current: reviewIndex + 1, total })}
            </span>
          </div>

          <Progress
            value={((reviewIndex + 1) / total) * 100}
            size="sm"
            aria-label={t('settlement.reviewProgress', { current: reviewIndex + 1, total })}
            className="mb-6"
          />

          <div className="finance-panel mb-6 rounded-lg p-4 sm:p-6">
            <h3 className="text-lg font-bold text-finance-primary mb-4">{req.payee}</h3>

            <InfoGrid
              className="mb-6"
              items={[
                { label: t('field.payee'), value: req.payee },
                { label: t('field.date'), value: req.date },
                { label: t('field.phone'), value: req.phone },
                { label: t('field.session'), value: req.session },
                ...(!req.isCorporateCard
                  ? [
                      {
                        label: t('field.bankAndAccount'),
                        value: `${req.bankName} ${req.bankAccount}`
                      }
                    ]
                  : []),
                {
                  label: t('field.committee'),
                  value:
                    req.committee === 'operations'
                      ? t('committee.operations')
                      : t('committee.preparation')
                }
              ]}
            />

            <ItemsTable
              items={req.items}
              totalAmount={req.totalAmount}
              totalAmountUsd={req.totalAmountUsd}
            />

            <ReceiptGallery receipts={req.receipts} />

            {bankBookUrl && !req.isCorporateCard && (
              <div className="mb-6">
                <h3 className="text-sm font-medium text-finance-primary mb-3">
                  {t('field.bankBook')}
                </h3>
                <div className="inline-block max-w-full overflow-hidden rounded-lg border border-finance-border">
                  <a href={bankBookUrl} target="_blank" rel="noopener noreferrer">
                    <BankBookPreview
                      url={bankBookUrl}
                      alt={t('field.bankBook')}
                      maxHeight="max-h-48"
                      className="object-contain bg-finance-surface"
                    />
                  </a>
                  <div className="px-3 py-2 bg-finance-surface border-t border-finance-border">
                    <a
                      href={bankBookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-finance-primary hover:underline"
                    >
                      {t('settings.bankBookViewDrive')}
                    </a>
                  </div>
                </div>
              </div>
            )}

            <InfoGrid
              className="border-t border-finance-border pt-4"
              items={[
                {
                  label: t('field.requestedBy'),
                  value: `${req.requestedBy.name} (${req.requestedBy.email})`
                },
                ...(req.reviewedBy
                  ? [
                      {
                        label: t('approval.reviewedBy'),
                        value: `${req.reviewedBy.name} (${req.reviewedBy.email})`
                      }
                    ]
                  : []),
                {
                  label: t('field.approvedBy'),
                  value: req.approvedBy ? `${req.approvedBy.name} (${req.approvedBy.email})` : '-'
                }
              ]}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <Button variant="danger" size="sm" shape="pill" onClick={() => onReject(req.id)}>
              {t('approval.reject')}
            </Button>
            <Button variant="primary" size="sm" shape="pill" onClick={onInclude}>
              {t('settlement.confirmInclude')}
            </Button>
          </div>
        </div>

        <div className="hidden sm:block shrink-0">
          <ReviewChecklist
            items={SETTLEMENT_CHECKLIST}
            stage="settlement"
            excludeKeys={
              req.isCorporateCard ? ['bankBookNameMatches', 'bankBookCorrect'] : undefined
            }
          />
        </div>
      </div>

      <ForceRejectionModal
        key={rejectingRequestId ?? ''}
        open={!!rejectingRequestId}
        onClose={onRejectClose}
        onConfirm={onRejectConfirm}
        isPending={forceRejectPending}
      />
    </>
  )
}
