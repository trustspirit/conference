import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from 'trust-ui-react'
import type { Receipt, RequestItem } from '../../types'
import { useCreateRequests } from '../../hooks/queries/useRequests'
import { discardReceiptUploads } from './submitRequest'
import {
  hasMixedCurrency,
  splitRequestByCurrency,
  type NewRequest
} from '../../lib/splitRequestByCurrency'

export interface PreparedRequest {
  payload: NewRequest
  items: RequestItem[]
  receipts: Receipt[]
  /** Receipts uploaded for this submission, rolled back if it never becomes a request. */
  uploadedReceiptPaths: string[]
}

/**
 * Runs the upload/prepare step and creates the request. A mixed-currency request
 * pauses at the currency-split dialog; its receipts are already uploaded, so the
 * dialog stays open on failure and a retry does not upload them again.
 *
 * `onCreated` runs while `submitting` is still true, which is what lets the
 * pages' navigation blockers wave the post-submit redirect through.
 */
export function useRequestSubmission(onCreated: () => void) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const createRequests = useCreateRequests()
  const [submitting, setSubmitting] = useState(false)
  const [pendingSplit, setPendingSplit] = useState<PreparedRequest | null>(null)
  const [splitOpen, setSplitOpen] = useState(false)

  const reportFailure = (err: unknown) => {
    console.error(err)
    toast({ variant: 'danger', message: t('form.submitFailed') })
  }

  const submit = async (prepare: () => Promise<PreparedRequest>) => {
    setSubmitting(true)
    let prepared: PreparedRequest | null = null
    try {
      prepared = await prepare()
      if (hasMixedCurrency(prepared.items)) {
        setPendingSplit(prepared)
        setSplitOpen(true)
        return
      }
      await createRequests.mutateAsync([prepared.payload])
      onCreated()
    } catch (err) {
      // A failed prepare already rolled back its own uploads.
      if (prepared) await discardReceiptUploads(prepared.uploadedReceiptPaths)
      reportFailure(err)
    } finally {
      setSubmitting(false)
    }
  }

  const confirmSplit = async (usdReceiptPaths: Set<string>) => {
    if (!pendingSplit) return
    setSubmitting(true)
    try {
      await createRequests.mutateAsync(
        splitRequestByCurrency(pendingSplit.payload, usdReceiptPaths)
      )
      setSplitOpen(false)
      onCreated()
    } catch (err) {
      reportFailure(err)
    } finally {
      setSubmitting(false)
    }
  }

  return {
    submitting,
    submit,
    splitDialogProps: {
      open: splitOpen,
      items: pendingSplit?.items ?? [],
      receipts: pendingSplit?.receipts ?? [],
      submitting,
      onConfirm: confirmSplit,
      // A new submit uploads again, so the receipts held for the split are let go.
      onCancel: () => {
        setSplitOpen(false)
        if (pendingSplit) void discardReceiptUploads(pendingSplit.uploadedReceiptPaths)
        setPendingSplit(null)
      }
    }
  }
}
