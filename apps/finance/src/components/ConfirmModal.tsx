import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog, Button } from 'trust-ui-react'
import { RequestItem } from '../types'
import { formatAmount, formatTotals, getItemCurrency } from '../lib/currency'

/**
 * Object URLs pin the file in memory until revoked, so each preview owns its URL
 * for exactly as long as its <img> is mounted.
 */
function FilePreviewImage({ file }: { file: File }) {
  const attachObjectUrl = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img) return
      const url = URL.createObjectURL(file)
      img.src = url
      return () => URL.revokeObjectURL(url)
    },
    [file]
  )
  return (
    <img ref={attachObjectUrl} alt={file.name} className="h-48 w-full bg-white object-contain" />
  )
}

interface SummaryItem {
  label: string
  value: string
}

interface Props {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title?: string
  items: SummaryItem[]
  totalAmount?: number
  /** Optional USD total (shown alongside KRW totalAmount when > 0) */
  totalAmountUsd?: number
  totalLabel?: string
  confirmLabel?: string
  cancelLabel?: string
  /** Items for receipt cross-check */
  requestItems?: RequestItem[]
  /** Receipt files for preview */
  receiptFiles?: File[]
  /** Disable the confirm button (e.g. while the underlying mutation is in flight) */
  isPending?: boolean
}

export default function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  items,
  totalAmount,
  totalAmountUsd,
  totalLabel,
  confirmLabel,
  cancelLabel,
  requestItems,
  receiptFiles,
  isPending = false
}: Props) {
  const { t } = useTranslation()
  const resolvedTitle = title ?? t('form.confirmTitle')
  const resolvedTotalLabel = totalLabel ?? t('field.totalAmount')
  const resolvedConfirm = confirmLabel ?? t('form.confirmSubmit')
  const resolvedCancel = cancelLabel ?? t('common.cancel')

  const files = receiptFiles ?? []
  const hasReceiptPreview = files.length > 0
  const closeUnlessPending = () => {
    if (!isPending) onClose()
  }

  return (
    <Dialog open={open} onClose={closeUnlessPending} size={hasReceiptPreview ? 'lg' : 'md'}>
      <Dialog.Title onClose={closeUnlessPending} showClose>
        {resolvedTitle}
      </Dialog.Title>
      <Dialog.Content>
        <div className="text-sm space-y-2 mb-4">
          {items.map((item, i) => (
            <div key={i} className="flex justify-between gap-3">
              <span className="shrink-0 text-finance-muted">{item.label}</span>
              <span className="min-w-0 break-words text-right text-finance-text">{item.value}</span>
            </div>
          ))}
        </div>

        {totalAmount !== undefined && (
          <div className="bg-finance-primary-surface border border-finance-border rounded p-3 mb-4">
            <div className="flex justify-between text-sm font-medium gap-2">
              <span>{resolvedTotalLabel}</span>
              <span className="text-right tabular-nums">
                {formatTotals(totalAmount, totalAmountUsd || 0)}
              </span>
            </div>
            <p className="text-xs text-finance-primary mt-2">
              {t('form.totalAmountCheck', {
                amount: formatTotals(totalAmount, totalAmountUsd || 0)
              })}
            </p>
          </div>
        )}

        {hasReceiptPreview && (
          <div className="mb-4">
            <p className="mb-2 text-xs font-medium text-finance-muted">
              {t('form.receiptPreview')}
            </p>

            {requestItems && requestItems.length > 0 && (
              <div className="mb-3 p-2 bg-finance-surface border border-finance-border rounded text-xs">
                <table className="w-full">
                  <tbody>
                    {requestItems.map((item, i) => (
                      <tr key={i}>
                        <td className="py-0.5 text-finance-muted">
                          {item.description}
                          {item.transportDetail && (
                            <div className="mt-0.5 text-[10px] text-finance-muted">
                              {item.transportDetail.transportType === 'car'
                                ? t('field.transportCar')
                                : t('field.transportPublic')}
                              {' · '}
                              {item.transportDetail.tripType === 'round'
                                ? t('field.tripRound')
                                : t('field.tripOneWay')}
                              {' · '}
                              {item.transportDetail.departure} → {item.transportDetail.destination}
                              {item.transportDetail.transportType === 'car' &&
                                item.transportDetail.distanceKm &&
                                ` · ${item.transportDetail.distanceKm}km`}
                            </div>
                          )}
                        </td>
                        <td className="py-0.5 text-right font-medium tabular-nums text-finance-text">
                          {formatAmount(item.amount, getItemCurrency(item))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:max-h-60 sm:grid-cols-2 sm:overflow-y-auto">
              {files.map((f, i) => (
                <div
                  key={i}
                  className="border border-finance-border rounded overflow-hidden bg-finance-surface"
                >
                  {f.type.startsWith('image/') ? (
                    <FilePreviewImage file={f} />
                  ) : (
                    <div className="w-full h-48 bg-white flex items-center justify-center p-4">
                      <div className="flex flex-col items-center gap-2">
                        <svg
                          aria-hidden="true"
                          className="h-12 w-12 text-finance-danger"
                          fill="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zM14 8V3l5 5h-5zm-2 8.5c0 .28-.22.5-.5.5h-2c-.28 0-.5-.22-.5-.5v-4c0-.28.22-.5.5-.5h2c.28 0 .5.22.5.5v4z" />
                        </svg>
                        <span className="text-xs text-finance-muted text-center truncate max-w-[90%]">
                          {f.name}
                        </span>
                      </div>
                    </div>
                  )}
                  <p className="truncate border-t border-finance-border px-1.5 py-1 text-[10px] text-finance-muted">
                    {f.name}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Dialog.Content>
      <Dialog.Actions>
        <Button variant="outline" onClick={onClose} disabled={isPending}>
          {resolvedCancel}
        </Button>
        <Button variant="primary" onClick={onConfirm} loading={isPending}>
          {resolvedConfirm}
        </Button>
      </Dialog.Actions>
    </Dialog>
  )
}
