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
  // A decision made before the queue was known waits for it rather than ending the run;
  // the stage is kept because the decided request's status moves on meanwhile.
  const [settling, setSettling] = useState<{ run: Run; message?: string } | null>(null)
  const isFirstMount = useRef(true)
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // A plain member has nothing to act on and may not list other people's requests.
  const {
    data: openRequests,
    isSuccess,
    isError,
    isFetching
  } = useRequestsByStatus(projectId, OPEN_STATUSES, {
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
    // Leaving already: a replace here would cancel the navigation away.
    if (navState?.run || slideState === 'out' || !stage || !openRequests || !decider) return
    navigate(location.pathname, { replace: true, state: { ...navState, run } })
  }, [navState, slideState, stage, openRequests, decider, run, navigate, location.pathname])

  const goTo = useCallback(
    (targetId: string, nextRun: Run | undefined = run) => {
      setSlideState('out')
      leaveTimer.current = setTimeout(() => {
        window.scrollTo({ top: 0 })
        navigate(`/request/${targetId}`, { state: { from: backPath, run: nextRun } })
      }, SLIDE_MS)
    },
    [navigate, backPath, run]
  )

  // Replace, so Back from the list does not reopen the request just decided.
  const finish = useCallback(
    (doneStage: DecisionStage) => {
      toast({ variant: 'success', message: t(`approval.stageDone.${doneStage}`) })
      navigate(backPath, { replace: true, state: { stageDone: doneStage } })
    },
    [toast, t, navigate, backPath]
  )

  // Callers pass the nextId they saw before the mutation: its success refetches the queue.
  const advance = useCallback(
    (targetId: string | null, message?: string) => {
      if (targetId) {
        if (message) toast({ variant: 'success', message })
        goTo(targetId)
      } else if (run) {
        setSlideState('out')
        setSettling({ run, message })
      }
    },
    [toast, goTo, run]
  )

  useEffect(() => {
    if (!settling) return
    if (isError) return finish(settling.run.stage)
    if (!isSuccess || isFetching || !decider) return
    setSettling(null)
    const { stage: runStage, ids } = settling.run
    const fresh = stageQueue(runStage, openRequests, decider).map((r) => r.id)
    const next = nextInRun(ids, fresh, requestId)
    if (!next) return finish(runStage)
    if (settling.message) toast({ variant: 'success', message: settling.message })
    goTo(next, { stage: runStage, ids: ids.length ? ids : fresh })
  }, [
    settling,
    isError,
    isSuccess,
    isFetching,
    decider,
    openRequests,
    requestId,
    finish,
    toast,
    goTo
  ])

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

  // Back on a request someone already moved past this stage: it is no longer part of the run.
  const inRunStage = !!status && stageOf(status) === stage
  return { stage: inRunStage ? stage : null, nextId, remainingCount, slideState, goTo, advance }
}

// No translate at rest: any translate makes the panel the containing block of the
// phone's fixed DecisionBar inside it.
export const slideClass: Record<SlideState, string> = {
  idle: 'transition-all duration-300 ease-in-out opacity-100',
  out: 'transition-all duration-300 ease-in-out -translate-x-full opacity-0',
  in: 'translate-x-full opacity-0'
}
