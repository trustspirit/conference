import { useMemo } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { useProjectRole } from './useProjectRole'
import { isProjectClosed } from '../lib/projectClosed'
import { approvalUsdRate, DEFAULT_APPROVAL_THRESHOLD, isStaff } from '../lib/roles'
import type { Decider } from '../lib/decisionQueue'

/** The viewer as someone who reviews or approves; null when they have nothing to decide here. */
export function useDecider(): Decider | null {
  const { user } = useAuth()
  const { currentProject } = useProject()
  const role = useProjectRole()
  const uid = user?.uid
  return useMemo(() => {
    if (!uid || !role || !isStaff(role) || !currentProject || isProjectClosed(currentProject))
      return null
    return {
      role,
      uid,
      memberRoles: currentProject.memberRoles ?? {},
      threshold: currentProject.directorApprovalThreshold ?? DEFAULT_APPROVAL_THRESHOLD,
      usdRate: approvalUsdRate(currentProject)
    }
  }, [uid, role, currentProject])
}
