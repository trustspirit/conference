import { MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, IconButton } from 'trust-ui-react'
import { Receipt, ReceiptDisplaySize, ReceiptDisplaySizes } from '../types'
import { DEFAULT_RECEIPT_DISPLAY_SIZE, resolveReceiptDisplaySize } from '../lib/receiptDisplaySize'
import BankBookPreview from './BankBookPreview'

const iconProps = {
  width: 14,
  height: 14,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true
}

function ExpandIcon() {
  return (
    <svg {...iconProps}>
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  )
}

function ShrinkIcon() {
  return (
    <svg {...iconProps}>
      <polyline points="4 14 10 14 10 20" />
      <polyline points="20 10 14 10 14 4" />
      <line x1="14" y1="10" x2="21" y2="3" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  )
}

interface Props {
  receipts: Receipt[]
  title?: string
  /** storagePath → 명시적 표시 크기. 키가 없으면 `defaultSize`를 상속한다. */
  displaySizes?: ReceiptDisplaySizes
  /** 프로젝트의 기본 표시 크기. 생략하면 'normal'. */
  defaultSize?: ReceiptDisplaySize
  /** When provided, each tile shows a toggle to flip the receipt's PDF size.
   *  Receives the receipt's storagePath and the desired next size. */
  onToggleDisplaySize?: (storagePath: string, next: 'normal' | 'large') => void | Promise<void>
  /** When true, disables the toggle button while a size update is in flight. */
  isPending?: boolean
}

export default function ReceiptGallery({
  receipts,
  title,
  displaySizes,
  defaultSize,
  onToggleDisplaySize,
  isPending
}: Props) {
  const { t } = useTranslation()
  if (receipts.length === 0) return null

  const handleToggle = (e: MouseEvent, storagePath: string, isLarge: boolean) => {
    e.preventDefault()
    e.stopPropagation()
    if (!onToggleDisplaySize || !storagePath) return
    onToggleDisplaySize(storagePath, isLarge ? 'normal' : 'large')
  }

  return (
    <div className="mb-6">
      <h3 className="mb-3 text-sm font-medium text-finance-primary">
        {title ?? t('field.receipts')} ({receipts.length})
      </h3>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {receipts.map((r, i) => {
          const fileUrl = r.url || r.driveUrl
          const thumbUrl =
            r.url ||
            (r.driveFileId
              ? `https://drive.google.com/thumbnail?id=${r.driveFileId}&sz=w400`
              : undefined)
          const size = resolveReceiptDisplaySize(displaySizes, r.storagePath, defaultSize)
          const isLarge = size === 'large'
          // Badge only deviations from the default; badging every tile in a
          // 'large'-default project would hide the exceptions.
          const effectiveDefault = defaultSize ?? DEFAULT_RECEIPT_DISPLAY_SIZE
          const badge =
            size === effectiveDefault
              ? null
              : isLarge
                ? t('receipts.sizeLargeBadge')
                : t('receipts.sizeNormalBadge')
          const canToggle = onToggleDisplaySize && !!r.storagePath
          return (
            <a
              key={i}
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block overflow-hidden rounded-lg border border-finance-border transition-colors hover:border-finance-primary"
            >
              <div className="relative aspect-[3/4] overflow-hidden bg-finance-surface">
                {fileUrl ? (
                  <BankBookPreview
                    url={thumbUrl || fileUrl}
                    alt={r.fileName}
                    isPdf={/\.pdf$/i.test(r.fileName) || undefined}
                    maxHeight=""
                    className="absolute inset-0 w-full h-full object-contain"
                  />
                ) : null}
                {badge && (
                  <Badge
                    variant="solid"
                    color="success"
                    size="sm"
                    className="absolute left-1 top-1"
                  >
                    {badge}
                  </Badge>
                )}
                {canToggle && (
                  <div className="absolute right-1.5 top-1.5">
                    <IconButton
                      shape="pill"
                      label={isLarge ? t('receipts.markNormal') : t('receipts.markLarge')}
                      tooltip
                      variant="outline"
                      size="sm"
                      onClick={(e) => handleToggle(e, r.storagePath, isLarge)}
                      disabled={isPending}
                      pressed={isLarge}
                      className="bg-white"
                      icon={isLarge ? <ShrinkIcon /> : <ExpandIcon />}
                    />
                  </div>
                )}
              </div>
              <span className="block truncate border-t border-finance-border bg-finance-surface px-2 py-1 text-[11px] text-finance-body">
                {r.fileName}
              </span>
            </a>
          )
        })}
      </div>
    </div>
  )
}
