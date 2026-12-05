import { useState, useEffect } from 'react'
import { cn } from '../lib/cn'

interface Props {
  url: string
  alt: string
  maxHeight?: string
  className?: string
  isPdf?: boolean
}

function isPdfUrl(url: string): boolean {
  try {
    const decoded = decodeURIComponent(url)
    return /\.pdf(\?|$)/i.test(decoded)
  } catch {
    return /\.pdf(\?|$)/i.test(url)
  }
}

function PdfPreview({ url, alt, maxHeight, className }: Omit<Props, 'isPdf'>) {
  const [loaded, setLoaded] = useState<{ url: string; blobUrl: string | null } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let objectUrl: string | null = null

    fetch(url, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error('fetch failed')
        return res.blob()
      })
      .then((blob) => {
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setLoaded({ url, blobUrl: objectUrl })
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setLoaded({ url, blobUrl: null })
      })

    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url])

  const current = loaded?.url === url ? loaded : null
  const error = current !== null && current.blobUrl === null
  const blobUrl = current?.blobUrl ?? null

  if (error) {
    return (
      <div
        className={cn(
          'flex items-center justify-center bg-finance-muted-surface text-finance-muted text-xs',
          maxHeight,
          'aspect-3/4',
          className
        )}
      >
        PDF
      </div>
    )
  }

  if (!blobUrl) {
    return (
      <div
        className={cn(
          'flex items-center justify-center bg-finance-surface text-finance-placeholder text-xs',
          maxHeight,
          'aspect-3/4',
          className
        )}
      >
        …
      </div>
    )
  }

  return (
    <div className={cn('relative overflow-hidden', maxHeight, 'aspect-3/4', className)}>
      <iframe
        src={`${blobUrl}#toolbar=0&navpanes=0`}
        className="absolute top-0 left-0 border-none pointer-events-none"
        style={{
          width: '300%',
          height: '300%',
          transform: 'scale(0.333)',
          transformOrigin: 'top left'
        }}
        title={alt}
      />
    </div>
  )
}

export default function BankBookPreview({
  url,
  alt,
  maxHeight = 'max-h-32',
  className,
  isPdf
}: Props) {
  if (isPdf ?? isPdfUrl(url)) {
    return <PdfPreview url={url} alt={alt} maxHeight={maxHeight} className={className} />
  }

  return <ImagePreview url={url} alt={alt} maxHeight={maxHeight} className={className} />
}

function ImagePreview({ url, alt, maxHeight, className }: Omit<Props, 'isPdf'>) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  if (failedUrl === url) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={cn(
          'flex items-center justify-center bg-finance-muted-surface text-xs text-finance-muted',
          maxHeight,
          className
        )}
      >
        {alt}
      </div>
    )
  }
  return (
    <img
      src={url}
      alt={alt}
      onError={() => setFailedUrl(url)}
      className={cn(maxHeight, className)}
    />
  )
}
