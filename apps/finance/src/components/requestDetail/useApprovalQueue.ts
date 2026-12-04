import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useToast } from 'trust-ui-react'
import { useRequestsByStatus } from '../../hooks/queries/useRequests'
import {
  nextInRun,
  stageOf,
  stageQueue,
  type Decider,
  type DecisionStage
} from '../../lib/decisionQueue'
import type { RequestStatus } from '../../types'

const OPEN_STATUSES = ['pending', 'reviewed'] as const
const SLIDE_MS = 300

export type SlideState = 'idle' | 'out' | 'in'

interface Run {
  stage: DecisionStage
  ids: string[]
}

export interface QueueNavState {
  from?: string
  run?: Run
  stageDone?: DecisionStage
}

interface Options {
  requestId: string | undefined
  status: RequestStatus | undefined
  projectId: string | undefined
  decider: Decider | null
  backPath: string
}

/** Walks the viewer through one stage's waiting requests in an order fixed when the run starts. */
export function useApprovalQueue({ requestId, status, projectId, decider, backPath }: Options) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const navState = location.state as QueueNavState | null
  const [slideState, setSlideState] = useState<SlideState>('idle')
  const isFirstMount = useRef(true)
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // A plain member has nothing to act on and may not list other people's requests.
  const { data: openRequests } = useRequestsByStatus(projectId, OPEN_STATUSES, {
    enabled: !!decider
  })

  const stage = navState?.run?.stage ?? (status ? stageOf(status) : null)
  const waiting = useMemo(
    () =>
      stage && decider && openRequests
        ? stageQueue(stage, openRequests, decider).map((r) => r.id)
        : [],
    [stage, decider, openRequests]
  )
  const run = useMemo(
    () => navState?.run ?? (stage ? { stage, ids: waiting } : undefined),
    [navState?.run, stage, waiting]
  )
  const nextId = run ? nextInRun(run.ids, waiting, requestId) : null
  const remainingCount = waiting.filter((id) => id !== requestId).length

  // Fix the order when the run starts so a refetch mid-run cannot reshuffle what comes next.
  useEffect(() => {
    if (navState?.run || !stage || !openRequests || !decider) return
    navigate(location.pathname, { replace: true, state: { ...navState, run } })
  }, [navState, stage, openRequests, decider, run, navigate, location.pathname])

  const goTo = useCallback(
    (targetId: string) => {
      setSlideState('out')
      leaveTimer.current = setTimeout(() => {
        window.scrollTo({ top: 0 })
        navigate(`/request/${targetId}`, { state: { from: backPath, run } })
      }, SLIDE_MS)
    },
    [navigate, backPath, run]
  )

  // Callers pass the nextId they saw before the mutation: its success refetches the queue.
  const advance = useCallback(
    (targetId: string | null, message?: string) => {
      if (targetId) {
        if (message) toast({ variant: 'success', message })
        goTo(targetId)
      } else if (stage) {
        toast({ variant: 'success', message: t(`approval.stageDone.${stage}`) })
        navigate(backPath, { state: { stageDone: stage } })
      } else {
        if (message) toast({ variant: 'success', message })
        navigate(backPath)
      }
    },
    [toast, goTo, stage, t, navigate, backPath]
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

  return { stage, nextId, remainingCount, slideState, goTo, advance }
}

export const slideClass: Record<SlideState, string> = {
  idle: 'transition-all duration-300 ease-in-out translate-x-0 opacity-100',
  out: 'transition-all duration-300 ease-in-out -translate-x-full opacity-0',
  in: 'translate-x-full opacity-0'
}
