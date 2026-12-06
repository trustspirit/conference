import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useToast } from 'trust-ui-react'
import { useAuth } from '../../contexts/AuthContext'
import { queryKeys } from '../../hooks/queries/queryKeys'
import { useUploadReceipts } from '../../hooks/queries/useCloudFunctions'
import type { PaymentRequest, RequestItem } from '../../types'
import { DEFAULT_SESSION, isOnlyCarTransport, type RequesterValues } from './requestFormModel'
import {
  attachRouteMaps,
  buildRequestPayload,
  collectProfileUpdates,
  discardReceiptUploads,
  uploadReceiptFiles,
  uploadVendorBankBook
} from './submitRequest'
import type { PreparedRequest } from './useRequestSubmission'

export interface PrepareInput {
  projectId: string
  values: RequesterValues
  items: RequestItem[]
  routePaths: Map<number, number[]>
  files: File[]
  comments: string
  isVendorRequest: boolean
  isCorporateCard: boolean
  vendorBankBookFile: File | null
  inlineBankBookFile: File | null
  inlineSignature: string
  /** A resubmission keeps the original's receipts and vendor bank book unless replaced. */
  original?: PaymentRequest
}

/** Uploads everything a new request or resubmission needs and builds its payload. */
export function usePrepareRequest() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { user, appUser, updateAppUser } = useAuth()
  const queryClient = useQueryClient()
  const uploadReceipts = useUploadReceipts()

  return async (input: PrepareInput): Promise<PreparedRequest> => {
    if (!user || !appUser) throw new Error('not_signed_in')
    const { projectId, values, isVendorRequest, isCorporateCard, original } = input

    const receipts =
      input.files.length > 0
        ? await uploadReceiptFiles(
            uploadReceipts.mutateAsync,
            input.files,
            values.committee,
            projectId
          )
        : original && !isOnlyCarTransport(input.items)
          ? original.receipts
          : []
    // Only receipts uploaded here are ours to roll back; a resubmission's reused ones are not.
    const uploadedReceiptPaths = input.files.length > 0 ? receipts.map((r) => r.storagePath) : []

    try {
      const { items, failedCount } = await attachRouteMaps(
        input.items,
        input.routePaths,
        values.committee,
        projectId
      )
      if (failedCount > 0) {
        toast({ variant: 'info', message: t('form.routeMapCaptureFailed', { count: failedCount }) })
      }

      const vendorBankBook =
        isVendorRequest && input.vendorBankBookFile
          ? await uploadVendorBankBook(input.vendorBankBookFile)
          : { storagePath: original?.vendorBankBookPath, url: original?.vendorBankBookUrl }

      if (!isVendorRequest) {
        const profileUpdates = await collectProfileUpdates({
          appUser,
          values,
          isCorporateCard,
          inlineBankBookFile: input.inlineBankBookFile,
          inlineSignature: input.inlineSignature
        })
        if (Object.keys(profileUpdates).length > 0) {
          await updateAppUser(profileUpdates)
          queryClient.invalidateQueries({ queryKey: queryKeys.users.all() })
        }
      }

      const payload = buildRequestPayload({
        projectId,
        values,
        session: DEFAULT_SESSION,
        items,
        receipts,
        requester: user,
        appUser,
        inlineSignature: input.inlineSignature,
        comments: input.comments,
        originalRequestId: original?.id ?? null,
        isVendorRequest,
        isCorporateCard,
        vendorBankBook: { path: vendorBankBook.storagePath, url: vendorBankBook.url }
      })
      return { payload, items, receipts, uploadedReceiptPaths }
    } catch (err) {
      await discardReceiptUploads(uploadedReceiptPaths)
      throw err
    }
  }
}
