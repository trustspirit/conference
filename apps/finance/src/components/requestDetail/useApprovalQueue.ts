import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useRequestsByStatus } from '../../hooks/queries/useRequests'
import { canReviewCommittee, canFinalApproveCommittee, isStaff } from '../../lib/roles'
import type { ProjectRole } from '../../types'

const OPEN_STATUSES = ['pending', 'reviewed'] as const
const SLIDE_MS = 300

export type SlideState = 'idle' | 'out' | 'in'

interface Options {
  requestId: string | undefined
  projectId: string | undefined
  uid: string | undefined
  role: ProjectRole
  backPath: string
}

/** The staff member's queue of requests still waiting on them, and the slide between them. */
export function useApprovalQueue({ requestId, projectId, uid, role, backPath }: Options) {
  const navigate = useNavigate()
  const [slideState, setSlideState] = useState<SlideState>('idle')
  const isFirstMount = useRef(true)
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // A plain member has nothing to act on and may not list other people's requests.
  const { data: openRequests = [] } = useRequestsByStatus(projectId, OPEN_STATUSES, {
    enabled: isStaff(role)
  })

  const actionable = useMemo(() => {
    if (!uid) return []
    return openRequests.filter((r) => {
      if (r.requestedBy.uid === uid) return false
      if (r.status === 'pending') return canReviewCommittee(role, r.committee)
      return r.status === 'reviewed' && canFinalApproveCommittee(role, r.committee)
    })
  }, [openRequests, uid, role])

  const currentIndex = actionable.findIndex((r) => r.id === requestId)
  const nextId =
    currentIndex >= 0 && currentIndex < actionable.length - 1
      ? actionable[currentIndex + 1].id
      : null
  const remainingCount = currentIndex >= 0 ? actionable.length - currentIndex - 1 : 0

  // Callers pass the `nextId` they saw before firing a mutation: its success
  // invalidates the request list, which drops the current item and would make
  // a freshly computed nextId point nowhere by the time the slide-out ends.
  const leaveTo = useCallback(
    (targetId: string | null) => {
      setSlideState('out')
      leaveTimer.current = setTimeout(() => {
        window.scrollTo({ top: 0 })
        if (targetId) navigate(`/request/${targetId}`, { state: { from: backPath } })
        else navigate(backPath)
      }, SLIDE_MS)
    },
    [navigate, backPath]
  )

  useEffect(
    () => () => {
      if (leaveTimer.current) clearTimeout(leaveTimer.current)
    },
    []
  )

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false
      return
    }
    let settleFrame = 0
    const enterFrame = requestAnimationFrame(() => {
      setSlideState('in')
      settleFrame = requestAnimationFrame(() => setSlideState('idle'))
    })
    return () => {
      cancelAnimationFrame(enterFrame)
      cancelAnimationFrame(settleFrame)
    }
  }, [requestId])

  return { nextId, remainingCount, slideState, leaveTo }
}

export const slideClass: Record<SlideState, string> = {
  idle: 'transition-all duration-300 ease-in-out translate-x-0 opacity-100',
  out: 'transition-all duration-300 ease-in-out -translate-x-full opacity-0',
  in: 'translate-x-full opacity-0'
}
