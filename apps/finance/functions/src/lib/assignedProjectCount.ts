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
