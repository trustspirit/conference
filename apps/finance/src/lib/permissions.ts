import { ProjectRole } from '../types'
import { ACTION_PERMISSIONS, type Action } from '../../functions/src/shared/permissions'

export { ACTION_PERMISSIONS, type Action }

export function can(role: ProjectRole | null, action: Action): boolean {
  if (role == null) return false
  return ACTION_PERMISSIONS[action].includes(role)
}
