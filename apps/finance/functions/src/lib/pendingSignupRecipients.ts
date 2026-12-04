import { projectAdminUids } from './projectRole'

/**
 * 가입 대기 알림의 수신자 uid 목록을 결정한다. Firestore 접근은 호출자가 한다.
 *
 * 수신자는 가입자가 요청한 프로젝트(projectId)의 관리자(시스템 관리자인 멤버 포함)이고,
 * 관리자가 없으면 super_admin 으로 폴백한다.
 */
export function resolvePendingSignupRecipients(
  projectId: string | null | undefined,
  projectMemberRoles: Record<string, string> | null | undefined,
  superAdminUids: string[],
  systemAdminUids: string[] = []
): string[] {
  if (projectId && projectMemberRoles) {
    const admins = projectAdminUids(projectMemberRoles, systemAdminUids)
    if (admins.length > 0) return admins
  }

  // 폴백 없이 조용히 종료하면 설정 실수 하나로 가입 신호가 사라진다.
  // super_admin 은 어차피 미배정 사용자 배정 권한을 가진 최종 책임자다.
  return [...new Set(superAdminUids)]
}
