import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from 'trust-ui-react'
import { useUpdateRequestReceiptDisplaySizes } from './queries/useRequests'
import type { PaymentRequest, ReceiptDisplaySize, ReceiptDisplaySizes } from '../types'

export interface ReceiptSizeToggle {
  displaySizes: ReceiptDisplaySizes
  /** Undefined when the toggle can't save (disabled or owning request unknown), which hides the button. */
  onToggleDisplaySize?: (storagePath: string, next: 'normal' | 'large') => Promise<void>
  isPending: boolean
  defaultSize?: ReceiptDisplaySize
}

// Sizes are stored on the original request, which pdfExport reads, so a toggle on a settlement shows in the PDF.
// Explicit value > project default > 'normal': 'normal' is saved explicitly, since deleting the key means "inherit".
export function useReceiptSizeToggle(
  requests: PaymentRequest[] | undefined,
  projectId: string | undefined,
  enabled: boolean,
  projectDefault?: ReceiptDisplaySize
): ReceiptSizeToggle {
  const { t } = useTranslation()
  const { toast } = useToast()
  const mutation = useUpdateRequestReceiptDisplaySizes()

  const { displaySizes, ownerByPath } = useMemo(() => {
    const sizes: ReceiptDisplaySizes = {}
    const owner = new Map<string, PaymentRequest>()
    for (const request of requests ?? []) {
      Object.assign(sizes, request.receiptDisplaySizes ?? {})
      for (const receipt of request.receipts ?? []) {
        if (receipt.storagePath && !owner.has(receipt.storagePath)) {
          owner.set(receipt.storagePath, request)
        }
      }
    }
    return { displaySizes: sizes, ownerByPath: owner }
  }, [requests])

  if (!enabled) return { displaySizes, isPending: false, defaultSize: projectDefault }
  if (ownerByPath.size === 0) return { displaySizes, isPending: false, defaultSize: projectDefault }

  const onToggleDisplaySize = async (storagePath: string, next: 'normal' | 'large') => {
    const owner = ownerByPath.get(storagePath)
    if (!owner || !projectId) {
      toast({ variant: 'danger', message: t('receipts.sizeUpdateFailed') })
      return
    }
    const map: ReceiptDisplaySizes = { ...(owner.receiptDisplaySizes ?? {}) }
    map[storagePath] = next

    try {
      await mutation.mutateAsync({
        requestId: owner.id,
        projectId,
        receiptDisplaySizes: map
      })
    } catch {
      toast({ variant: 'danger', message: t('receipts.sizeUpdateFailed') })
    }
  }

  return {
    displaySizes,
    onToggleDisplaySize,
    isPending: mutation.isPending,
    defaultSize: projectDefault
  }
}
