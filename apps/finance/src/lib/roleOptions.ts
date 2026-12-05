import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProjectRole } from '../types'
import { ALL_ROLES } from './roles'

/**
 * Roles a project admin may hand out from the member screens. Project admins are
 * set up once when a project is created and are deliberately kept off these
 * screens, so 'admin' is never offered.
 */
const ASSIGNABLE_PROJECT_ROLES: ProjectRole[] = ALL_ROLES.filter((role) => role !== 'admin')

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
