import { FieldValue } from 'firebase-admin/firestore'

/** uid 가 멤버로 들어 있는 프로젝트 수. 삭제 대기(soft delete) 프로젝트도 센다. */
export function countAssignedProjects(
  projectMemberRoles: (Record<string, unknown> | null | undefined)[],
  uid: string
): number {
  let count = 0
  for (const memberRoles of projectMemberRoles) {
    if (memberRoles && memberRoles[uid] !== undefined) count++
  }
  return count
}

/** memberRoles 변경 전후를 비교해 추가/제거된 uid 를 돌려준다. */
export function changedMemberUids(
  before: Record<string, unknown>,
  after: Record<string, unknown>
): string[] {
  const added = Object.keys(after).filter((uid) => !(uid in before))
  const removed = Object.keys(before).filter((uid) => !(uid in after))
  return [...added, ...removed]
}

/** 배정 수 갱신 패치. 프로젝트가 하나라도 생기면 가입 요청 필드를 지운다. */
export function assignmentPatch(count: number): Record<string, unknown> {
  if (count > 0) {
    return {
      assignedProjectCount: count,
      requestedProjectId: FieldValue.delete(),
      requestedAt: FieldValue.delete()
    }
  }
  return { assignedProjectCount: 0 }
}
