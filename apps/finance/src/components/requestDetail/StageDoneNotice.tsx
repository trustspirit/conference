import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Banner } from 'trust-ui-react'
import { useProject } from '../../contexts/ProjectContext'
import { useRequestsByStatus } from '../../hooks/queries/useRequests'
import { useDecider } from '../../hooks/useDecider'
import {
  otherStage,
  stageQueue,
  STAGE_LIST_PATH,
  type DecisionStage
} from '../../lib/decisionQueue'
import type { QueueNavState } from './useApprovalQueue'

const OPEN_STATUSES = ['pending', 'reviewed'] as const

/** Shown where a finished review/approve run lands, pointing at the other stage if it has work. */
export default function StageDoneNotice({ className }: { className?: string }) {
  const navigate = useNavigate()
  const { pathname, search, hash, state } = useLocation()
  const fromRun = (state as QueueNavState | null)?.stageDone
  const [done, setDone] = useState(fromRun)
  // Shown once: drop it from history so a refresh or Back does not bring it again.
  useEffect(() => {
    if (fromRun) navigate(pathname + search + hash, { replace: true })
  }, [fromRun, navigate, pathname, search, hash])
  return done ? (
    <OtherStageBanner done={done} className={className} onDismiss={() => setDone(undefined)} />
  ) : null
}

function OtherStageBanner({
  done,
  className,
  onDismiss
}: {
  done: DecisionStage
  className?: string
  onDismiss: () => void
}) {
  const { t } = useTranslation()
  const { currentProject } = useProject()
  const decider = useDecider()
  const { data } = useRequestsByStatus(currentProject?.id, OPEN_STATUSES, { enabled: !!decider })
  const other = otherStage(done)
  const count = decider && data ? stageQueue(other, data, decider).length : 0
  if (count === 0) return null
  return (
    <Banner
      className={className}
      status="success"
      role="status"
      title={t(`approval.stageDone.${done}`)}
      actions={
        <Link to={STAGE_LIST_PATH[other]} className="finance-text-link text-sm">
          {t(`approval.viewStage.${other}`, { count })}
        </Link>
      }
      onDismiss={onDismiss}
      dismissLabel={t('common.close')}
    />
  )
}
