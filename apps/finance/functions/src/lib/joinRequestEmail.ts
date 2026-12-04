/** 가입 요청 알림 메일의 수신자별 버튼 링크. super_admin 은 전용 화면으로 안내한다. */
export function joinRequestLinkPath(isSuperAdmin: boolean): string {
  return isSuperAdmin ? '/super-admin/users' : '/admin/users'
}

/** 여러 프로젝트를 관리하는 수신자를 위한 안내 문구 (프로젝트명은 이스케이프된 값을 넘길 것). */
export function joinRequestSwitchHint(escapedProjectName: string): string {
  return `여러 대회를 관리한다면 화면 위 대회 선택에서 이 대회(${escapedProjectName})를 고른 뒤 확인하세요.`
}
