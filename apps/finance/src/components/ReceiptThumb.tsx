import { useState } from 'react'
import { cn } from '../lib/cn'

const BOX = 'h-11 w-11 shrink-0 rounded border border-finance-border-soft bg-finance-surface'

/** Fixed 44px receipt thumbnail; PDFs and images that fail to load fall back to a file-type label. */
export default function ReceiptThumb({ url, fileName }: { url: string; fileName: string }) {
  const [failed, setFailed] = useState(false)
  const isPdf = /\.pdf$/i.test(fileName)
  if (isPdf || failed) {
    return (
      <span
        className={cn(
          BOX,
          'flex items-center justify-center text-[10px] font-semibold text-finance-muted'
        )}
      >
        {isPdf ? 'PDF' : 'FILE'}
      </span>
    )
  }
  return (
    <img
      src={url}
      alt={fileName}
      width={44}
      height={44}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={cn(BOX, 'object-cover')}
    />
  )
}
