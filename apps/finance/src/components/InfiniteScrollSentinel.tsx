import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Spinner } from 'trust-ui-react'

interface Props {
  hasNextPage: boolean | undefined
  isFetchingNextPage: boolean
  fetchNextPage: () => void
  /** The last page failed: stop auto-loading and offer a retry instead. */
  failed?: boolean
  rootRef?: React.RefObject<HTMLElement | null>
}

export default function InfiniteScrollSentinel({
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  failed = false,
  rootRef
}: Props) {
  const { t } = useTranslation()
  const sentinelRef = useRef<HTMLDivElement>(null)
  const stateRef = useRef({ hasNextPage, isFetchingNextPage, fetchNextPage, failed })

  useEffect(() => {
    stateRef.current = { hasNextPage, isFetchingNextPage, fetchNextPage, failed }
  })

  useEffect(() => {
    const el = sentinelRef.current
    if (!el) return

    // Re-observe after each page finishes loading. IntersectionObserver only
    // reports intersection changes, so a sentinel that stays visible after a
    // short/filtered page would otherwise never request the following page.
    const observer = new IntersectionObserver(
      ([entry]) => {
        const { hasNextPage, isFetchingNextPage, fetchNextPage, failed } = stateRef.current
        if (entry.isIntersecting && hasNextPage && !isFetchingNextPage && !failed) {
          fetchNextPage()
        }
      },
      { root: rootRef?.current ?? null, rootMargin: '100px' }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [rootRef, hasNextPage, isFetchingNextPage])

  if (!hasNextPage) return null
  if (failed && !isFetchingNextPage)
    return (
      <div className="flex h-14 items-center justify-center gap-2 text-sm text-finance-muted">
        {t('common.loadMoreFailed')} ·
        <Button variant="ghost" size="sm" onClick={() => fetchNextPage()}>
          {t('common.retry')}
        </Button>
      </div>
    )

  return (
    <div ref={sentinelRef} className="flex h-14 items-center justify-center">
      {isFetchingNextPage && <Spinner size="sm" label={t('common.loading')} />}
    </div>
  )
}
