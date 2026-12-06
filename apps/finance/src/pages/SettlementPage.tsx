import { useMemo, useState, useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '@conference/firebase'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { useProjectRole } from '../hooks/useProjectRole'
import { PaymentRequest, AppUser, Currency } from '../types'
import { canSeeCommitteeRequests } from '../lib/roles'
import { useApprovedRequests, useForceRejectRequest } from '../hooks/queries/useRequests'
import { useCreateSettlement } from '../hooks/queries/useSettlements'
import { buildSettlementDocs } from '../lib/settlementBuilder'
import { useUser } from '../hooks/queries/useUsers'
import { useBudgetUsage } from '../hooks/useBudgetUsage'
import { useToast } from 'trust-ui-react'
import Layout from '../components/Layout'
import ConfirmDialog from '../components/ConfirmDialog'
import { isProjectClosed } from '../lib/projectClosed'
import EmptyState from '../components/EmptyState'
import TextLink from '../components/TextLink'
import SettlementSelectTable from '../components/settlement/SettlementSelectTable'
import LoadErrorBanner from '../components/LoadErrorBanner'
import SettlementReviewStep from '../components/settlement/SettlementReviewStep'
import SettlementSummary from '../components/settlement/SettlementSummary'
import { formatTotals } from '../lib/currency'
import UnsavedChangesGuard from '../components/settings/UnsavedChangesGuard'
import { COLLECTIONS } from '../../functions/src/shared/collections'

type ReviewPhase = 'select' | 'review' | 'summary'

const payeeKey = (req: PaymentRequest) => {
  if (req.isCorporateCard) {
    return `cc|${req.requestedBy.uid}|${req.committee}|${req.session}`
  }
  if (req.isVendorRequest) {
    return `vendor|${req.bankName}|${req.bankAccount}|${req.committee}|${req.session}`
  }
  return `${req.requestedBy.uid}|${req.bankName}|${req.bankAccount}|${req.committee}|${req.session}`
}

export default function SettlementPage() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { user, appUser } = useAuth()
  const { currentProject } = useProject()
  const projectRole = useProjectRole() ?? 'user'
  const navigate = useNavigate()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [processing, setProcessing] = useState(false)
  const [lastClickedIndex, setLastClickedIndex] = useState<number | null>(null)
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean
    onConfirm: () => void
    title: string
    message: string
    confirmLabel: string
    destructive: boolean
  }>({
    open: false,
    onConfirm: () => {},
    title: '',
    message: '',
    confirmLabel: '',
    destructive: false
  })
  const closeConfirm = () => setConfirmDialog((prev) => ({ ...prev, open: false }))

  const [reviewPhase, setReviewPhase] = useState<ReviewPhase>('select')
  const [reviewSnapshot, setReviewSnapshot] = useState<PaymentRequest[]>([])
  const [reviewIndex, setReviewIndex] = useState(0)
  const [reviewedIds, setReviewedIds] = useState<Set<string>>(new Set())
  const [rejectedIds, setRejectedIds] = useState<Set<string>>(new Set())
  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null)

  const {
    data: allRequests = [],
    isLoading: loading,
    isLoadingError: loadError,
    refetch,
    isFetching
  } = useApprovedRequests(currentProject?.id)
  const createSettlementMutation = useCreateSettlement()
  const forceRejectMutation = useForceRejectRequest()
  const budgetUsage = useBudgetUsage()

  const requests = useMemo(
    () => allRequests.filter((r) => canSeeCommitteeRequests(projectRole, r.committee)),
    [allRequests, projectRole]
  )

  // Requests settled or rejected elsewhere drop out of the approved list; ignore their stale ids.
  const selectedRequests = useMemo(
    () => requests.filter((r) => selected.has(r.id)),
    [requests, selected]
  )
  const selectedIds = useMemo(() => new Set(selectedRequests.map((r) => r.id)), [selectedRequests])

  const currentReviewRequest = reviewSnapshot[reviewIndex] as PaymentRequest | undefined
  const { data: currentRequester } = useUser(
    reviewPhase === 'review' ? currentReviewRequest?.requestedBy.uid : undefined
  )

  const handleRowClick = useCallback(
    (id: string, index: number, e: { shiftKey: boolean }) => {
      if (e.shiftKey && lastClickedIndex !== null) {
        const start = Math.min(lastClickedIndex, index)
        const end = Math.max(lastClickedIndex, index)
        setSelected((prev) => {
          const next = new Set(prev)
          for (let i = start; i <= end; i++) {
            next.add(requests[i].id)
          }
          return next
        })
      } else {
        setSelected((prev) => {
          const next = new Set(prev)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }
      setLastClickedIndex(index)
    },
    [lastClickedIndex, requests]
  )

  const toggleAll = () => {
    if (selectedIds.size === requests.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(requests.map((r) => r.id)))
    }
  }

  const startReview = () => {
    if (selectedIds.size === 0) return
    setReviewSnapshot([...selectedRequests])
    setReviewIndex(0)
    setReviewedIds(new Set())
    setRejectedIds(new Set())
    setReviewPhase('review')
  }

  const advanceReview = () => {
    if (reviewIndex < reviewSnapshot.length - 1) {
      setReviewIndex(reviewIndex + 1)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      setReviewPhase('summary')
    }
  }

  // Rejections are already saved, so going back skips them.
  let previousIndex = reviewIndex - 1
  while (previousIndex >= 0 && rejectedIds.has(reviewSnapshot[previousIndex].id)) previousIndex--

  const handlePrevious = () => {
    const prev = reviewSnapshot[previousIndex]
    setReviewedIds((ids) => {
      const next = new Set(ids)
      next.delete(prev.id)
      return next
    })
    setReviewIndex(previousIndex)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleConfirmInclude = () => {
    if (!currentReviewRequest) return
    setReviewedIds((prev) => new Set(prev).add(currentReviewRequest.id))
    advanceReview()
  }

  const handleRejectConfirm = (reason: string) => {
    if (!user || !appUser || !rejectingRequestId) return
    const approverName = appUser.displayName || appUser.name
    forceRejectMutation.mutate(
      {
        requestId: rejectingRequestId,
        projectId: currentProject!.id,
        approver: { uid: user.uid, name: approverName, email: appUser.email },
        rejectionReason: reason
      },
      {
        onSuccess: () => {
          setRejectedIds((prev) => new Set(prev).add(rejectingRequestId))
          setRejectingRequestId(null)
          advanceReview()
        },
        onError: () => {
          toast({ variant: 'danger', message: t('approval.forceRejectFailed') })
        }
      }
    )
  }

  const doBackToSelect = useCallback(() => {
    setReviewPhase('select')
    setReviewSnapshot([])
    setReviewIndex(0)
    setReviewedIds(new Set())
    setRejectedIds(new Set())
  }, [])

  const backToSelect = () => {
    if (reviewedIds.size > 0 || rejectedIds.size > 0) {
      setConfirmDialog({
        open: true,
        destructive: true,
        title: t('settlement.backToSelect'),
        confirmLabel: t('settlement.backToSelect'),
        message: [
          t('settlement.backToSelectConfirm'),
          rejectedIds.size > 0 && t('settlement.rejectedStay', { count: rejectedIds.size })
        ]
          .filter(Boolean)
          .join('\n'),
        onConfirm: () => {
          closeConfirm()
          doBackToSelect()
        }
      })
      return
    }
    doBackToSelect()
  }

  const includedRequests = reviewSnapshot.filter((r) => reviewedIds.has(r.id))

  const groupedByPayee = includedRequests.reduce<Record<string, PaymentRequest[]>>((acc, req) => {
    const key = payeeKey(req)
    if (!acc[key]) acc[key] = []
    acc[key].push(req)
    return acc
  }, {})

  const doFinalSettle = useRef<(() => Promise<void>) | undefined>(undefined)
  doFinalSettle.current = async () => {
    if (!user || !appUser || !currentProject || reviewedIds.size === 0) return

    setProcessing(true)
    try {
      const creatorName = appUser.displayName || appUser.name

      const missingApproval = includedRequests.find((r) => !r.approvalSignature || !r.approvedBy)
      if (missingApproval) {
        toast({
          variant: 'danger',
          message: `${t('settlement.settleFailed')}: ${t('settlement.missingApprovalSignature', { payee: missingApproval.payee })}`
        })
        setProcessing(false)
        return
      }

      const requesterUids = [
        ...new Set(Object.values(groupedByPayee).map((reqs) => reqs[0].requestedBy.uid))
      ]
      const userDataMap = new Map<string, AppUser | null>()
      await Promise.all(
        requesterUids.map(async (uid) => {
          try {
            const snap = await getDoc(doc(db, COLLECTIONS.users, uid))
            userDataMap.set(uid, snap.exists() ? (snap.data() as AppUser) : null)
          } catch {
            userDataMap.set(uid, null)
          }
        })
      )

      // One batchId per (cardType, currency) so KRW and USD become separate reports.
      const batchIdCache = new Map<string, string>()
      const resolveBatchId = (isCorporateCard: boolean, currency: Currency) => {
        const key = `${isCorporateCard ? 'cc' : 'reg'}:${currency}`
        let id = batchIdCache.get(key)
        if (!id) {
          id = crypto.randomUUID()
          batchIdCache.set(key, id)
        }
        return id
      }

      const settlementData = buildSettlementDocs({
        groupedByPayee,
        projectId: currentProject.id,
        creator: { uid: user.uid, name: creatorName, email: appUser.email },
        creatorSignature: appUser.signature || null,
        userDataByUid: userDataMap,
        resolveBatchId
      })

      // Op-count check: tx reads + updates each requestId once per settlement it
      // appears in, plus one create per settlement.
      const allRequestRefs = settlementData.reduce((sum, s) => sum + s.requestIds.length, 0)
      const totalOps = allRequestRefs * 2 + settlementData.length
      if (totalOps > 500) {
        toast({
          variant: 'danger',
          message: `${t('settlement.settleFailed')}: ${t('settlement.tooManyOperations')}`
        })
        setProcessing(false)
        return
      }

      await createSettlementMutation.mutateAsync({
        projectId: currentProject.id,
        settlements: settlementData
      })
      setSelected(new Set())
      toast({
        variant: 'success',
        message: t('settlement.settledDone', { count: includedRequests.length })
      })
      navigate('/admin/settlements')
    } catch (error) {
      console.error('Failed to create settlement:', error)
      toast({ variant: 'danger', message: t('settlement.settleFailed') })
      const { data: fresh } = await refetch()
      if (fresh && includedRequests.some((r) => !fresh.some((f) => f.id === r.id))) {
        doBackToSelect()
      }
    } finally {
      setProcessing(false)
    }
  }

  const handleFinalSettle = () => {
    if (!user || !appUser || !currentProject || reviewedIds.size === 0) return
    setConfirmDialog({
      open: true,
      destructive: false,
      title: t('settlement.finalSettle'),
      confirmLabel: t('settlement.finalSettle'),
      message: t('settlement.settleConfirm', {
        count: reviewedIds.size,
        payeeCount: Object.keys(groupedByPayee).length
      }),
      onConfirm: () => {
        closeConfirm()
        doFinalSettle.current?.()
      }
    })
  }

  const selectedSummary =
    selectedIds.size > 0
      ? {
          count: selectedIds.size,
          payeeCount: new Set(selectedRequests.map(payeeKey)).size,
          amount: formatTotals(
            selectedRequests.reduce((sum, r) => sum + r.totalAmount, 0),
            selectedRequests.reduce((sum, r) => sum + (r.totalAmountUsd || 0), 0)
          )
        }
      : null

  const includedTotal = includedRequests.reduce((sum, r) => sum + r.totalAmount, 0)
  const includedTotalUsd = includedRequests.reduce((sum, r) => sum + (r.totalAmountUsd || 0), 0)

  const dialogs = (
    <>
      <UnsavedChangesGuard
        when={reviewPhase !== 'select' && reviewedIds.size > 0 && !processing}
        title={t('settlement.leaveTitle')}
        message={t('settlement.leaveMessage')}
      />
      <ConfirmDialog
        open={confirmDialog.open}
        onClose={closeConfirm}
        title={confirmDialog.title}
        confirmLabel={confirmDialog.confirmLabel}
        tone={confirmDialog.destructive ? 'danger' : 'primary'}
        onConfirm={confirmDialog.onConfirm}
      >
        {confirmDialog.message}
      </ConfirmDialog>
    </>
  )

  if (reviewPhase === 'summary') {
    return (
      <Layout>
        <SettlementSummary
          groupedByPayee={groupedByPayee}
          reviewedCount={reviewedIds.size}
          rejectedCount={rejectedIds.size}
          includedTotal={includedTotal}
          includedTotalUsd={includedTotalUsd}
          processing={processing}
          onSettle={handleFinalSettle}
          onBack={backToSelect}
        />
        {dialogs}
      </Layout>
    )
  }

  if (reviewPhase === 'review' && currentReviewRequest) {
    return (
      <Layout>
        <SettlementReviewStep
          request={currentReviewRequest}
          requester={currentRequester}
          reviewIndex={reviewIndex}
          total={reviewSnapshot.length}
          rejectingRequestId={rejectingRequestId}
          forceRejectPending={forceRejectMutation.isPending}
          onInclude={handleConfirmInclude}
          onReject={(id) => setRejectingRequestId(id)}
          onRejectConfirm={handleRejectConfirm}
          onRejectClose={() => setRejectingRequestId(null)}
          onPrevious={previousIndex >= 0 ? handlePrevious : undefined}
          onBack={backToSelect}
        />
        {dialogs}
      </Layout>
    )
  }

  if (isProjectClosed(currentProject))
    return (
      <Layout>
        <EmptyState title={t('settlement.closedEmpty')} />
        <TextLink to="/admin/settlements" className="mt-4">
          {t('settlement.backToList')}
        </TextLink>
      </Layout>
    )

  return (
    <Layout>
      <SettlementSelectTable
        requests={requests}
        selected={selectedIds}
        loading={loading}
        loadError={loadError && <LoadErrorBanner onRetry={() => refetch()} retrying={isFetching} />}
        budgetUsage={budgetUsage}
        selectedSummary={selectedSummary}
        onRowClick={handleRowClick}
        onToggleAll={toggleAll}
        onStartReview={startReview}
      />
      {dialogs}
    </Layout>
  )
}
