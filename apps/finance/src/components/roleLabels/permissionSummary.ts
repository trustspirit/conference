import type { Committee, ProjectRole } from '../../types'
import {
  GUIDE_ROLES,
  GUIDE_STAGES,
  guideProjectRole,
  roleScreens,
  stageActive,
  stageScope,
  type GuideRole,
  type GuideScreenId,
  type GuideStage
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
  /** Screens beyond the ones every role has, as the usage guide lists them. */
  screens: GuideScreenId[]
}

/** Screens every role has, listed once for the page instead of on every row. */
export function commonScreenIds(): GuideScreenId[] {
  const [first, ...rest] = GUIDE_ROLES.map((r) => roleScreens(r).map((s) => s.id))
  return first.filter((id) => rest.every((ids) => ids.includes(id)))
}

function committeeScope(role: ProjectRole, stage: 'review' | 'approve'): CommitteeScope[] {
  const cells = stageScope(role, stage)
  const committees = [...new Set(cells.map((c) => c.committee))]
  return committees.flatMap((committee) => {
    const allowed = (band: 'below' | 'above') =>
      cells.some((c) => c.committee === committee && c.band === band && c.allowed)
    if (!allowed('below') && !allowed('above')) return []
    return [{ committee, limited: !allowed('above') }]
  })
}

/** What a role can do, derived from the same permission code as the usage guide. */
export function roleSummary(guideRole: GuideRole): RoleSummary {
  const role = guideProjectRole(guideRole)
  const common = commonScreenIds()
  return {
    stages: GUIDE_STAGES.map((stage) => ({ stage, active: stageActive(role, stage) })),
    review: stageActive(role, 'review') ? committeeScope(role, 'review') : [],
    approve: stageActive(role, 'approve') ? committeeScope(role, 'approve') : [],
    screens: roleScreens(guideRole)
      .map((s) => s.id)
      .filter((id) => !common.includes(id))
  }
}
