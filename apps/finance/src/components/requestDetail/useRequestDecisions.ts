import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useToast } from 'trust-ui-react'
import { useAuth } from '../../contexts/AuthContext'
import {
  useCancelRequest,
  useReviewRequest,
  useApproveRequest,
  useRejectRequest,
  useForceRejectRequest,
  useRollbackApproval,
  useDeleteRequest
} from '../../hooks/queries/useRequests'
import { useSplitCorporateCardRequest } from '../../hooks/queries/useCloudFunctions'
import { canFinalApproveRequest } from '../../lib/roles'
import { formatAmount } from '../../lib/currency'
import type { PaymentRequest, ProjectRole } from '../../types'
import { exceedsDirectorThreshold } from './requestPermissions'
import { roleNameValues } from '../../lib/roleNames'

export type DecisionDialog =
  | 'review'
  | 'approve'
  | 'reject'
  | 'forceReject'
  | 'rollback'
  | 'delete'
  | 'split'
  | 'cancel'

interface Options {
  request: PaymentRequest | null | undefined
  projectId: string | undefined
  role: ProjectRole
  threshold: number
  isSelf: boolean
  nextId: string | null
  backPath: string
  leaveTo: (targetId: string | null) => void
}

export function useRequestDecisions({
  request,
  projectId,
  role,
  threshold,
  isSelf,
  nextId,
  backPath,
  leaveTo
}: Options) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { user, appUser, updateAppUser } = useAuth()
  const [dialog, setDialog] = useState<DecisionDialog | null>(null)
  const close = () => setDialog(null)

  const cancelMutation = useCancelRequest()
  const reviewMutation = useReviewRequest()
  const approveMutation = useApproveRequest()
  const rejectMutation = useRejectRequest()
  const forceRejectMutation = useForceRejectRequest()
  const rollbackMutation = useRollbackApproval()
  const deleteMutation = useDeleteRequest()
  const splitMutation = useSplitCorporateCardRequest(projectId)

  // 'already_processed' means another staff member acted on this request first.
  const handleActionError = (err: unknown) => {
    const code = err instanceof Error ? err.message : ''
    toast({
      variant: 'danger',
      message:
        code === 'already_processed' ? t('approval.alreadyProcessed') : t('approval.actionFailed')
    })
    queryClient.invalidateQueries({ queryKey: ['requests'] })
  }

  const actor = () => {
    if (!user || !appUser) return null
    return { uid: user.uid, name: appUser.displayName || appUser.name, email: appUser.email }
  }

  const openGuarded = (next: DecisionDialog, selfErrorKey: string) => {
    if (!request) return
    if (isSelf) {
      toast({ variant: 'danger', message: t(selfErrorKey) })
      return
    }
    setDialog(next)
  }

  const openReview = () => {
    if (!user || !appUser) return
    openGuarded('review', 'approval.selfReviewError')
  }

  const openApprove = () => {
    if (!request) return
    if (
      !isSelf &&
      !canFinalApproveRequest(
        role,
        request.committee,
        request.totalAmount,
        threshold,
        request.totalAmountUsd
      )
    ) {
      if (exceedsDirectorThreshold(request, threshold))
        toast({
          variant: 'info',
          message: t('approval.directorRequired', {
            amount: formatAmount(threshold, 'KRW'),
            ...roleNameValues(t)
          })
        })
      return
    }
    openGuarded('approve', 'approval.selfApproveError')
  }

  const openReject = () => openGuarded('reject', 'approval.selfRejectError')

  const confirmReview = () => {
    const reviewer = actor()
    if (!reviewer || !request || !projectId) return
    close()
    const capturedNext = nextId
    reviewMutation.mutate(
      { requestId: request.id, projectId, reviewer },
      { onSuccess: () => leaveTo(capturedNext), onError: handleActionError }
    )
  }

  const confirmApprove = (signature: string) => {
    const approver = actor()
    if (!approver || !request || !projectId) return
    const capturedNext = nextId
    const signatureChanged = !!signature && signature !== appUser?.signature
    approveMutation.mutate(
      { requestId: request.id, projectId, approver, signature },
      {
        onSuccess: () => {
          close()
          // The profile only learns the new signature once it is on an approved request.
          if (signatureChanged) updateAppUser({ signature }).catch(() => {})
          leaveTo(capturedNext)
        },
        onError: handleActionError
      }
    )
  }

  const confirmReject = (rejectionReason: string) => {
    const approver = actor()
    if (!approver || !request || !projectId) return
    const capturedNext = nextId
    rejectMutation.mutate(
      { requestId: request.id, projectId, approver, rejectionReason },
      {
        onSuccess: () => {
          close()
          leaveTo(capturedNext)
        },
        onError: handleActionError
      }
    )
  }

  const confirmForceReject = (rejectionReason: string) => {
    const approver = actor()
    if (!approver || !request || !projectId) return
    const capturedNext = nextId
    forceRejectMutation.mutate(
      { requestId: request.id, projectId, approver, rejectionReason },
      {
        onSuccess: () => {
          close()
          leaveTo(capturedNext)
        },
        onError: () => toast({ variant: 'danger', message: t('approval.forceRejectFailed') })
      }
    )
  }

  const confirmRollback = () => {
    if (!request || !projectId) return
    rollbackMutation.mutate(
      { requestId: request.id, projectId },
      {
        onSuccess: () => {
          close()
          toast({ variant: 'success', message: t('admin.rollbackSuccess') })
        },
        onError: () => toast({ variant: 'danger', message: t('admin.rollbackFailed') })
      }
    )
  }

  const confirmDelete = () => {
    if (!request || !projectId) return
    deleteMutation.mutate(
      { request, projectId },
      {
        onSuccess: () => {
          close()
          toast({ variant: 'success', message: t('admin.deleteSuccess') })
          navigate(backPath)
        },
        onError: () => toast({ variant: 'danger', message: t('admin.deleteFailed') })
      }
    )
  }

  const confirmCancel = () => {
    if (!request || !projectId) return
    close()
    cancelMutation.mutate(
      { requestId: request.id, projectId },
      { onSuccess: () => navigate('/my-requests'), onError: handleActionError }
    )
  }

  const confirmSplit = async (itemIndexes: number[], receiptPaths: string[]) => {
    if (!request) return
    try {
      await splitMutation.mutateAsync({
        requestId: request.id,
        corporateItemIndexes: itemIndexes,
        corporateReceiptPaths: receiptPaths
      })
      close()
      toast({ variant: 'success', message: t('corporateCardSplit.title') })
    } catch (err) {
      // The function throws a stable reason code as its message; unknown codes get the generic text.
      const reason = err instanceof Error ? err.message.replace(/^.*?:\s*/, '') : ''
      const key = `corporateCardSplit.error${reason}`
      const translated = t(key)
      toast({
        variant: 'danger',
        message: translated === key ? t('corporateCardSplit.errorUnknown') : translated
      })
    }
  }

  return {
    dialog,
    setDialog,
    close,
    openReview,
    openApprove,
    openReject,
    confirmReview,
    confirmApprove,
    confirmReject,
    confirmForceReject,
    confirmRollback,
    confirmDelete,
    confirmCancel,
    confirmSplit,
    pending: {
      cancel: cancelMutation.isPending,
      review: reviewMutation.isPending,
      approve: approveMutation.isPending,
      reject: rejectMutation.isPending,
      forceReject: forceRejectMutation.isPending,
      rollback: rollbackMutation.isPending,
      delete: deleteMutation.isPending,
      split: splitMutation.isPending
    }
  }
}
