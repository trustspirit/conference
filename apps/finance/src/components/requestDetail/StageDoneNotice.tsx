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
  const done = (useLocation().state as QueueNavState | null)?.stageDone
  return done ? <OtherStageBanner done={done} className={className} /> : null
}

function OtherStageBanner({ done, className }: { done: DecisionStage; className?: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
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
      onDismiss={() => navigate(pathname + search, { replace: true })}
      dismissLabel={t('common.close')}
    />
  )
}
