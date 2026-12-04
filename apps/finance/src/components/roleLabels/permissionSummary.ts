import type { Committee, ProjectRole } from '../../types'
import {
  GUIDE_ROLES,
  GUIDE_STAGES,
  roleTools,
  stageActive,
  stageScope,
  type GuideStage,
  type GuideToolId
} from '../../lib/usageGuide'

export interface CommitteeScope {
  committee: Committee
  /** Only up to the approval threshold (not above it, not USD). */
  limited: boolean
}

export interface RoleSummary {
  stages: { stage: GuideStage; active: boolean }[]
  review: CommitteeScope[]
  approve: CommitteeScope[]
  /** Screens beyond the ones every role has. */
  tools: GuideToolId[]
}

/** Tools every role has, listed once for the page instead of on every row. */
export function commonToolIds(): GuideToolId[] {
  const [first, ...rest] = GUIDE_ROLES.map((r) => roleTools(r).map((t) => t.id))
  return first.filter((id) => rest.every((ids) => ids.includes(id)))
}

function committeeScope(
  role: ProjectRole,
  stage: 'review' | 'approve',
  threshold: number
): CommitteeScope[] {
  const cells = stageScope(role, stage, threshold)
  const committees = [...new Set(cells.map((c) => c.committee))]
  return committees.flatMap((committee) => {
    const allowed = (band: 'below' | 'above') =>
      cells.some((c) => c.committee === committee && c.band === band && c.allowed)
    if (!allowed('below') && !allowed('above')) return []
    return [{ committee, limited: !allowed('above') }]
  })
}

/** What a role can do, derived from the same permission code as the usage guide. */
export function roleSummary(role: ProjectRole, threshold: number): RoleSummary {
  const common = commonToolIds()
  return {
    stages: GUIDE_STAGES.map((stage) => ({ stage, active: stageActive(role, stage) })),
    review: stageActive(role, 'review') ? committeeScope(role, 'review', threshold) : [],
    approve: stageActive(role, 'approve') ? committeeScope(role, 'approve', threshold) : [],
    tools: roleTools(role)
      .map((t) => t.id)
      .filter((id) => !common.includes(id))
  }
}
