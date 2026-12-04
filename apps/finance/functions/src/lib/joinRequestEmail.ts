/** 가입 요청 알림 메일의 수신자별 버튼 링크. super_admin 은 전용 화면으로 안내한다. */
export function joinRequestLinkPath(isSuperAdmin: boolean): string {
  return isSuperAdmin ? '/super-admin/users' : '/admin/users'
}

/** 수신자가 이 요청을 승인하는 화면 안내. 링크(joinRequestLinkPath)와 같은 화면을 가리킨다. */
export function joinRequestApproveHint(isSuperAdmin: boolean): string {
  return isSuperAdmin
    ? "관리 → 가입 승인·사용자의 '가입 승인'에서 대회와 역할을 골라 배정하면 대회 멤버로 추가됩니다."
    : "관리 → 대회 멤버의 '가입 요청'에서 역할을 골라 승인하면 대회 멤버로 추가됩니다."
}

/** 여러 대회를 관리하는 수신자를 위한 안내 문구 (대회명은 이스케이프된 값을 넘길 것). */
export function joinRequestSwitchHint(escapedProjectName: string): string {
  return `여러 대회를 관리한다면 화면 위 대회 선택에서 이 대회(${escapedProjectName})를 고른 뒤 확인하세요.`
}
