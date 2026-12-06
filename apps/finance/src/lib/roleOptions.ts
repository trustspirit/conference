import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProjectRole } from '../types'
import { PROJECT_ROLES } from '../../functions/src/shared/roles'

type AssignableRole = Exclude<ProjectRole, 'admin'>

/** Picker order: least → most privileged. */
const PICKER_RANK: Record<AssignableRole, number> = {
  user: 0,
  finance_ops: 1,
  approver_ops: 2,
  finance_prep: 3,
  approver_prep: 4,
  session_director: 5,
  logistic_admin: 6,
  executive: 7
}

/**
 * Roles a project admin may hand out from the member screens. Project admins are
 * set up once when a project is created and are deliberately kept off these
 * screens, so 'admin' is never offered.
 */
const ASSIGNABLE_PROJECT_ROLES = PROJECT_ROLES.filter(
  (role): role is AssignableRole => role !== 'admin'
).sort((a, b) => PICKER_RANK[a] - PICKER_RANK[b])

/** Sort order for member lists: most privileged first. */
export const PROJECT_ROLE_RANK: Record<ProjectRole, number> = {
  admin: 0,
  executive: 1,
  finance_prep: 2,
  session_director: 3,
  logistic_admin: 4,
  approver_ops: 5,
  approver_prep: 6,
  finance_ops: 7,
  user: 8
}

export function useAssignableRoleOptions() {
  const { t } = useTranslation()
  return useMemo(
    () => ASSIGNABLE_PROJECT_ROLES.map((role) => ({ value: role, label: t(`role.${role}`) })),
    [t]
  )
}
