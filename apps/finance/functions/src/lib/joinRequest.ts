import { isSystemRole } from '../shared/roles'

/**
 * 대기 중인 사용자가 새 프로젝트에 가입을 요청했다면 그 프로젝트 id 를, 아니면 null 을 돌려준다.
 * 대기 = systemRole 이 member(또는 없음) 이고 assignedProjectCount 가 0(또는 없음).
 */
export function newJoinRequest(
  before: Record<string, unknown> | undefined,
  after: Record<string, unknown> | undefined
): string | null {
  if (!after) return null
  const requested = after.requestedProjectId
  if (typeof requested !== 'string' || requested === '') return null
  if (before?.requestedProjectId === requested) return null

  const role = after.systemRole
  if (role != null && !(isSystemRole(role) && role === 'member')) return null
  const count = after.assignedProjectCount
  if (count !== undefined && count !== null && count !== 0) return null
  return requested
}
