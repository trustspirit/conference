/**
 * Storage 경로 검증의 순수 계산부. 삭제 대상 경로는 모두 클라이언트가 쓸 수 있는
 * 문서 필드에서 오므로, Admin SDK 로 지우기 전에 반드시 여기서 범위를 좁힌다.
 */

interface RouteMapItem {
  transportDetail?: { routeMapImage?: { storagePath?: unknown } | null } | null
}

interface PurgeableRequest {
  requestedBy?: { uid?: unknown } | null
  receipts?: { storagePath?: unknown }[] | null
  items?: RouteMapItem[] | null
  vendorBankBookPath?: unknown
}

function isSafePath(path: unknown): path is string {
  return (
    typeof path === 'string' &&
    path.length > 0 &&
    !path.startsWith('/') &&
    !path.split('/').some((segment) => segment === '..' || segment === '')
  )
}

function isSafeSegment(segment: unknown): segment is string {
  return typeof segment === 'string' && segment.length > 0 && !segment.includes('/')
}

/** 본인 통장사본 폴더(`bankbook/{uid}/`) 아래의 파일인지. */
export function isOwnBankBookPath(uid: string, path: unknown): path is string {
  return isSafeSegment(uid) && isSafePath(path) && path.startsWith(`bankbook/${uid}/`)
}

/** 신청서 항목이 참조하는 경로맵 파일 경로. `routemaps/` 밖의 값은 버린다. */
export function routeMapPathsOf(items: RouteMapItem[] | null | undefined): string[] {
  const paths: string[] = []
  for (const item of items ?? []) {
    const path = item?.transportDetail?.routeMapImage?.storagePath
    if (isSafePath(path) && path.startsWith('routemaps/')) paths.push(path)
  }
  return paths
}

/**
 * 프로젝트를 영구 삭제할 때 이 신청서 때문에 지워도 되는 파일 경로.
 * 영수증/경로맵은 해당 프로젝트 폴더 아래, 업체 통장사본은 신청자 본인 폴더 아래일
 * 때만 포함한다 — 그 밖을 가리키는 값은 다른 프로젝트나 다른 사람의 파일일 수 있다.
 */
export function purgeablePathsOf(projectId: string, request: PurgeableRequest): string[] {
  if (!isSafeSegment(projectId)) return []
  const paths: string[] = []

  for (const receipt of request.receipts ?? []) {
    const path = receipt?.storagePath
    if (isSafePath(path) && path.startsWith(`receipts/${projectId}/`)) paths.push(path)
  }

  for (const path of routeMapPathsOf(request.items)) {
    if (path.startsWith(`routemaps/${projectId}/`)) paths.push(path)
  }

  const ownerUid = request.requestedBy?.uid
  const vendorPath = request.vendorBankBookPath
  if (
    isSafeSegment(ownerUid) &&
    isSafePath(vendorPath) &&
    vendorPath.startsWith(`vendor-bankbook/${ownerUid}/`)
  ) {
    paths.push(vendorPath)
  }

  return paths
}

/** 업로드 후 신청서에 붙지 못한 영수증을 업로더가 되돌릴 수 있는 기간. */
export const RECEIPT_DISCARD_WINDOW_MS = 24 * 60 * 60 * 1000

/** 업로더 본인이 최근 올렸고 아직 본인 신청서가 참조하지 않는 영수증만 지울 수 있다. */
export function isDiscardableReceipt(
  file: { path: unknown; uploadedBy: unknown; createdMs: number },
  uid: string,
  nowMs: number,
  referenced: ReadonlySet<string>
): boolean {
  return (
    isSafePath(file.path) &&
    file.path.startsWith('receipts/') &&
    file.uploadedBy === uid &&
    nowMs - file.createdMs < RECEIPT_DISCARD_WINDOW_MS &&
    !referenced.has(file.path)
  )
}
