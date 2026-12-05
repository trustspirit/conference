import { useMemo } from 'react'
import { Link, useParams, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Banner, Button, Dialog } from 'trust-ui-react'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { useRequest, useResubmissionCount } from '../hooks/queries/useRequests'
import { useUser } from '../hooks/queries/useUsers'
import { effectiveSystemRole, useProjectRole } from '../hooks/useProjectRole'
import { useBudgetUsage } from '../hooks/useBudgetUsage'
import { useDecider } from '../hooks/useDecider'
import { useReceiptSizeToggle } from '../hooks/useReceiptSizeToggle'
import { isProjectClosed } from '../lib/projectClosed'
import {
  isStaff,
  isDirectorRole,
  approvalUsdRate,
  exceedsApprovalThreshold,
  krwEquivalent,
  DEFAULT_APPROVAL_THRESHOLD
} from '../lib/roles'
import { formatAmount, formatTotals } from '../lib/currency'
import { REVIEW_CHECKLIST, APPROVAL_CHECKLIST } from '../constants/reviewChecklist'
import Layout from '../components/Layout'
import LoadErrorBanner from '../components/LoadErrorBanner'
import StatusBadge from '../components/StatusBadge'
import InfoGrid from '../components/InfoGrid'
import ItemsTable from '../components/ItemsTable'
import ReceiptGallery from '../components/ReceiptGallery'
import StatusProgress from '../components/StatusProgress'
import ReviewChecklist from '../components/ReviewChecklist'
import CorporateCardSplitDialog from '../components/CorporateCardSplitDialog'
import { DetailSkeleton } from '../components/skeletons'
import {
  ApprovalModal,
  RejectionModal,
  ForceRejectionModal,
  RollbackConfirmModal,
  DeleteConfirmModal
} from '../components/AdminRequestModals'
import {
  getRequestPermissions,
  directorRequiredText
} from '../components/requestDetail/requestPermissions'
import {
  useApprovalQueue,
  slideClass,
  type QueueNavState
} from '../components/requestDetail/useApprovalQueue'
import { useRequestDecisions } from '../components/requestDetail/useRequestDecisions'
import RequestActionBar from '../components/requestDetail/RequestActionBar'
import { DecisionBarSpacer } from '../components/DecisionBar'
import QueueNav from '../components/requestDetail/QueueNav'
import RequesterActions from '../components/requestDetail/RequesterActions'
import RequestNotices from '../components/requestDetail/RequestNotices'
import BankBookSection from '../components/requestDetail/BankBookSection'
import ApprovalTrail from '../components/requestDetail/ApprovalTrail'
import { cn } from '../lib/cn'

const CORPORATE_CARD_SKIPPED_CHECKS = ['bankBookNameMatches', 'bankBookCorrect']

export default function RequestDetailPage() {
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const { user, appUser } = useAuth()
  const { currentProject } = useProject()
  const role = useProjectRole() ?? 'user'
  const isSuperAdmin = effectiveSystemRole(appUser) === 'super_admin'
  const location = useLocation()
  const backPath = (location.state as QueueNavState | null)?.from || '/'
  const threshold = currentProject?.directorApprovalThreshold ?? DEFAULT_APPROVAL_THRESHOLD
  const usdRate = approvalUsdRate(currentProject)
  const budgetUsage = useBudgetUsage()
  const closed = isProjectClosed(currentProject)

  const {
    data: request,
    isLoading: requestLoading,
    error: requestError,
    refetch: refetchRequest,
    isFetching: requestFetching
  } = useRequest(id)
  const { data: requester, isLoading: requesterLoading } = useUser(request?.requestedBy.uid)
  const loading = requestLoading || requesterLoading

  // Receipt PDF sizes are stored on this request document.
  const receiptSizeToggleRequests = useMemo(() => (request ? [request] : []), [request])
  const receiptSizeToggle = useReceiptSizeToggle(
    receiptSizeToggleRequests,
    currentProject?.id,
    isStaff(role) && !closed,
    currentProject?.defaultReceiptDisplaySize
  )

  const decider = useDecider()
  const queue = useApprovalQueue({
    requestId: id,
    status: request?.status,
    projectId: currentProject?.id,
    decider,
    backPath
  })

  const isSelf = request?.requestedBy.uid === user?.uid
  const isDirectorRequest = isDirectorRole(
    request ? currentProject?.memberRoles?.[request.requestedBy.uid] : undefined
  )

  const decisions = useRequestDecisions({
    request,
    projectId: currentProject?.id,
    role,
    threshold,
    usdRate,
    isSelf,
    backPath,
    advance: queue.advance
  })

  const { data: resubmissionCount = 0 } = useResubmissionCount(request?.id, isSuperAdmin)

  if (loading)
    return (
      <Layout>
        <div className="mx-auto max-w-4xl">
          <DetailSkeleton />
        </div>
      </Layout>
    )
  if (requestError && !request)
    return (
      <Layout>
        <LoadErrorBanner onRetry={() => refetchRequest()} retrying={requestFetching} />
      </Layout>
    )
  // Requests of another project are not opened: the approval threshold, the
  // approval queue and the default receipt size all assume currentProject, so
  // rendering a mismatched request would show values computed for the wrong
  // project. SettlementReportPage uses the same guard.
  if (!request || (currentProject && request.projectId !== currentProject.id))
    return (
      <Layout>
        <div className="py-16 text-center text-finance-muted">{t('detail.notFound')}</div>
      </Layout>
    )

  const permissions = getRequestPermissions({
    request,
    role,
    isSelf,
    isDirectorRequest,
    isSuperAdmin,
    frozen: closed,
    threshold,
    usdRate
  })
  const showChecklist = permissions.canReview || permissions.canApprove
  const checklist = showChecklist && (
    <ReviewChecklist
      items={permissions.canReview ? REVIEW_CHECKLIST : APPROVAL_CHECKLIST}
      stage={permissions.canReview ? 'review' : 'approval'}
      excludeKeys={request.isCorporateCard ? CORPORATE_CARD_SKIPPED_CHECKS : undefined}
    />
  )
  const showDirectorHint =
    request.status === 'reviewed' &&
    !permissions.canApprove &&
    !isSelf &&
    exceedsApprovalThreshold(request.totalAmount, threshold, request.totalAmountUsd, usdRate)
  const convertedKrw = krwEquivalent(request.totalAmount, request.totalAmountUsd, usdRate)
  const bankBookUrl = request.isVendorRequest
    ? request.vendorBankBookUrl
    : requester?.bankBookUrl || requester?.bankBookDriveUrl
  const { dialog, close, setDialog, pending } = decisions

  return (
    <Layout>
      {checklist && <div className="mb-4 lg:hidden">{checklist}</div>}

      <div className="flex justify-center gap-6">
        <div className="min-w-0 max-w-4xl flex-1 overflow-x-clip">
          <div className={cn('finance-panel rounded-lg p-4 sm:p-6', slideClass[queue.slideState])}>
            <QueueNav
              backPath={backPath}
              stage={queue.stage}
              remainingCount={queue.remainingCount}
              nextId={queue.nextId}
              undecided={permissions.canReview || permissions.canApprove}
              onNext={queue.goTo}
            />
            <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <div className="min-w-0">
                <p className="text-sm text-finance-muted">
                  {t('detail.title')}
                  <span className="hidden sm:inline"> ({t('detail.subtitle')})</span>
                </p>
                <h1 className="mt-1 truncate text-2xl font-bold tracking-[-0.02em] text-finance-text sm:text-[1.75rem]">
                  {request.payee}
                </h1>
              </div>
              <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:gap-1.5">
                <StatusBadge status={request.status} />
                <p className="text-2xl font-bold tabular-nums tracking-[-0.01em] text-finance-primary sm:text-[1.75rem]">
                  {formatTotals(request.totalAmount, request.totalAmountUsd || 0)}
                </p>
                {(request.totalAmountUsd || 0) > 0 && convertedKrw !== null && (
                  <p className="text-xs tabular-nums text-finance-muted">
                    {t('approval.krwEquivalent', {
                      amount: formatAmount(Math.ceil(convertedKrw), 'KRW'),
                      rate: formatAmount(usdRate, 'KRW')
                    })}
                  </p>
                )}
              </div>
            </header>

            <StatusProgress status={request.status} signoff={request} />

            <RequestActionBar
              permissions={permissions}
              payee={request.payee}
              amount={formatTotals(request.totalAmount, request.totalAmountUsd || 0)}
              onReview={decisions.openReview}
              onApprove={decisions.openApprove}
              onReject={decisions.openReject}
              onOpen={setDialog}
            />

            {showDirectorHint && (
              <Banner
                className="mb-6"
                status="warning"
                title={directorRequiredText(t, request, threshold, usdRate)}
              />
            )}

            {!closed && (
              <RequesterActions
                request={request}
                uid={user?.uid}
                cancelPending={pending.cancel}
                onCancel={() => setDialog('cancel')}
              />
            )}

            <RequestNotices request={request} />

            <InfoGrid
              className="mb-6"
              items={[
                { label: t('field.payee'), value: request.payee },
                { label: t('field.date'), value: request.date },
                { label: t('field.phone'), value: request.phone },
                { label: t('field.session'), value: request.session },
                ...(!request.isCorporateCard
                  ? [
                      {
                        label: t('field.bankAndAccount'),
                        value: `${request.bankName} ${request.bankAccount}`
                      }
                    ]
                  : []),
                { label: t('committee.label'), value: t(`committee.${request.committee}`) }
              ]}
            />

            <ItemsTable
              items={request.items}
              totalAmount={request.totalAmount}
              totalAmountUsd={request.totalAmountUsd}
            />

            <ReceiptGallery receipts={request.receipts} {...receiptSizeToggle} />

            {!request.isCorporateCard && bankBookUrl && <BankBookSection url={bankBookUrl} />}

            {request.comments && (
              <div className="mb-6">
                <h3 className="mb-1 text-sm font-medium text-finance-primary">
                  {t('field.comments')}
                </h3>
                <p className="text-sm text-finance-muted">{request.comments}</p>
              </div>
            )}

            <ApprovalTrail request={request} requesterSignature={requester?.signature} />

            {request.status === 'settled' && request.settlementId && (
              <div className="mt-4 border-t border-finance-border pt-4 text-sm">
                <span className="text-finance-muted">{t('detail.settlementReport')}: </span>
                <Link
                  to={`/admin/settlement/${request.settlementId}`}
                  className="text-finance-primary hover:underline"
                >
                  {t('detail.viewReport')}
                </Link>
              </div>
            )}
          </div>
        </div>

        {checklist && <div className="hidden shrink-0 lg:block">{checklist}</div>}
      </div>
      {(permissions.canReview || permissions.canApprove || permissions.canReject) && (
        <DecisionBarSpacer />
      )}

      <Dialog open={dialog === 'review'} onClose={close} size="md">
        <Dialog.Title onClose={close} showClose>
          {t('checklist.confirmReview')}
        </Dialog.Title>
        <Dialog.Content>
          <p className="text-sm text-finance-muted">
            {t('checklist.confirmReviewBody', {
              payee: request.payee,
              amount: formatTotals(request.totalAmount, request.totalAmountUsd || 0)
            })}
          </p>
        </Dialog.Content>
        <Dialog.Actions>
          <Button variant="outline" onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" onClick={decisions.confirmReview} loading={pending.review}>
            {t('approval.review')}
          </Button>
        </Dialog.Actions>
      </Dialog>

      <Dialog open={dialog === 'cancel'} onClose={close} size="sm">
        <Dialog.Title onClose={close}>{t('approval.cancelRequest')}</Dialog.Title>
        <Dialog.Content>
          <p>{t('approval.cancelConfirm')}</p>
        </Dialog.Content>
        <Dialog.Actions>
          <Button variant="outline" onClick={close}>
            {t('common.goBack')}
          </Button>
          <Button variant="danger" onClick={decisions.confirmCancel}>
            {t('approval.cancelRequest')}
          </Button>
        </Dialog.Actions>
      </Dialog>

      <ApprovalModal
        key={dialog === 'approve' ? 'approval-open' : 'approval-closed'}
        open={dialog === 'approve'}
        onClose={close}
        request={request}
        bankBookUrl={bankBookUrl}
        budgetUsage={budgetUsage}
        savedSignature={appUser?.signature}
        onConfirm={decisions.confirmApprove}
        isPending={pending.approve}
      />

      <RejectionModal
        key={dialog === 'reject' ? 'rejection-open' : 'rejection-closed'}
        open={dialog === 'reject'}
        onClose={close}
        onConfirm={decisions.confirmReject}
        isPending={pending.reject}
      />

      <ForceRejectionModal
        key={dialog === 'forceReject' ? 'force-rejection-open' : 'force-rejection-closed'}
        open={dialog === 'forceReject'}
        onClose={close}
        onConfirm={decisions.confirmForceReject}
        isPending={pending.forceReject}
      />

      <RollbackConfirmModal
        open={dialog === 'rollback'}
        onClose={close}
        onConfirm={decisions.confirmRollback}
        isPending={pending.rollback}
        payee={request.payee}
      />

      <DeleteConfirmModal
        open={dialog === 'delete'}
        onClose={close}
        onConfirm={decisions.confirmDelete}
        isPending={pending.delete}
        payee={request.payee}
        receiptCount={request.receipts.length}
        routeMapCount={
          request.items.filter((i) => i.transportDetail?.routeMapImage?.storagePath).length
        }
        resubmissionCount={resubmissionCount}
      />

      <CorporateCardSplitDialog
        open={dialog === 'split'}
        items={request.items}
        receipts={request.receipts}
        submitting={pending.split}
        onConfirm={decisions.confirmSplit}
        onCancel={close}
      />
    </Layout>
  )
}
