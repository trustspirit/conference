import { useState, useEffect, useMemo, useRef } from 'react'
import { useAtomValue } from 'jotai'
import { useParticipantFilter } from '../hooks'
import { isLoadingAtom } from '../stores/dataStore'

const DISPLAY_BATCH_SIZE = 100

export function useParticipantsTabLogic() {
  // Export menu state
  const [showExportMenu, setShowExportMenu] = useState(false)

  // Filters run over the app-wide realtime participant list, so new, changed and removed
  // participants show up here without a second listener or a paginated re-read.
  const participantFilter = useParticipantFilter()
  const isPaginationLoading = useAtomValue(isLoadingAtom)
  const { filteredAndSortedParticipants } = participantFilter

  // Only rendering is paginated
  const [displayCount, setDisplayCount] = useState(DISPLAY_BATCH_SIZE)
  const visibleParticipants = useMemo(
    () => filteredAndSortedParticipants.slice(0, displayCount),
    [filteredAndSortedParticipants, displayCount]
  )
  const hasMore = displayCount < filteredAndSortedParticipants.length

  // Intersection Observer for infinite scroll
  const loadMoreRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const target = loadMoreRef.current
    if (!target || !hasMore) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setDisplayCount((count) => count + DISPLAY_BATCH_SIZE)
        }
      },
      { threshold: 0.1 }
    )
    observer.observe(target)

    return () => observer.disconnect()
  }, [hasMore, displayCount])

  return {
    // Pagination
    isPaginationLoading,
    hasMore,
    loadMoreRef,
    visibleParticipants,

    // Filter
    participantFilter,

    // Export
    showExportMenu,
    setShowExportMenu
  }
}
