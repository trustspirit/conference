import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import {
  onDocumentUpdated,
  onDocumentCreated,
  onDocumentUpdatedWithAuthContext
} from 'firebase-functions/v2/firestore'
import { defineSecret } from 'firebase-functions/params'
import * as admin from 'firebase-admin'
import { FieldValue } from 'firebase-admin/firestore'
import * as nodemailer from 'nodemailer'
import { randomUUID } from 'node:crypto'
import { splitCorporateCard, canSplitRequest, SplitValidationError } from './lib/splitCorporateCard'
import { canReadStoragePath, isValidUploadTarget } from './lib/storageAccess'
import { resolvePendingSignupRecipients } from './lib/pendingSignupRecipients'
import { resolveProjectRole } from './lib/projectRole'
import { joinRequestLinkPath, joinRequestSwitchHint } from './lib/joinRequestEmail'
import { newJoinRequest } from './lib/joinRequest'
import { computeProjectStats, archiveProjectSummary } from './lib/projectSummary'
import { isOwnBankBookPath, routeMapPathsOf, purgeablePathsOf } from './lib/storagePaths'
import { totalsCorrection } from './lib/requestTotals'
import {
  accountDeletionDenial,
  accountsToPurgeWithProject,
  type SystemRole
} from './lib/accountDeletion'

admin.initializeApp()

// --- Email notification secrets & config ---
const gmailUser = defineSecret('GMAIL_USER')
const gmailAppPassword = defineSecret('GMAIL_APP_PASSWORD')
const kakaoMobilityKey = defineSecret('KAKAO_MOBILITY_API_KEY')
const openaiApiKey = defineSecret('OPENAI_API_KEY')
const anthropicApiKey = defineSecret('ANTHROPIC_API_KEY')

function createTransporter() {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: gmailUser.value(),
      pass: gmailAppPassword.value()
    }
  })
}

const APP_URL = process.env.APP_URL!
const STORAGE_BUCKET = process.env.STORAGE_BUCKET!
const bucket = admin.storage().bucket(STORAGE_BUCKET)

interface FileInput {
  name: string
  data: string
}

interface UploadResult {
  fileName: string
  storagePath: string
  url: string
}

const MAX_UPLOAD_BYTES = 750 * 1024
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'application/pdf'])

// Verify file content matches its declared MIME using magic bytes — prevents a
// client from uploading an arbitrary blob (e.g. an executable) labeled as image/png.
function detectMimeFromMagic(buffer: Buffer): string | null {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png'
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg'
  }
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString() === '%PDF') {
    return 'application/pdf'
  }
  return null
}

// Strip directory separators / NUL / control chars to keep storagePath predictable.
function sanitizeFilename(name: string): string {
  // Replace control chars and path separators, and collapse runs of dots so
  // saved-webpage names (e.g. Coupang "...card-receipt_view..pdf") never put a
  // ".." into the storage path. Keeps download path-traversal validation happy.
  return (
    name
      // eslint-disable-next-line no-control-regex -- stripping control chars is the point
      .replace(/[\x00-\x1f/\\]/g, '_')
      .replace(/\.{2,}/g, '.')
      .slice(0, 200) || 'file'
  )
}

function storageUrlBase(storagePath: string): string {
  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(storagePath)}`
}

/**
 * 정산 문서는 정산 시점의 통장사본 URL 을 복사해 보관한다. 그 파일을 지우면 과거
 * 정산 리포트의 통장사본이 깨지므로, 참조하는 정산이 있으면 남겨 둔다.
 */
async function isReferencedBySettlement(storagePath: string): Promise<boolean> {
  const prefix = `${storageUrlBase(storagePath)}?`
  try {
    const snap = await admin
      .firestore()
      .collection('settlements')
      .where('bankBookUrl', '>=', prefix)
      .where('bankBookUrl', '<=', `${prefix}\uf8ff`)
      .limit(1)
      .get()
    return !snap.empty
  } catch (err) {
    // 확인할 수 없으면 지우지 않는다 — 고아 파일이 깨진 정산 리포트보다 낫다.
    console.error('Settlement reference check failed; keeping file', storagePath, err)
    return true
  }
}

async function uploadFileToStorage(file: FileInput, storagePath: string): Promise<UploadResult> {
  if (!file?.data || typeof file.data !== 'string' || !file.data.startsWith('data:')) {
    throw new HttpsError('invalid-argument', 'File data must be a base64 data URI')
  }
  const commaIdx = file.data.indexOf(',')
  if (commaIdx < 0) {
    throw new HttpsError('invalid-argument', 'Malformed data URI')
  }
  const header = file.data.slice(0, commaIdx) // e.g. "data:image/png;base64"
  const declaredMime = header.split(';')[0].split(':')[1]
  if (!ALLOWED_MIME_TYPES.has(declaredMime)) {
    throw new HttpsError('invalid-argument', `Disallowed file type: ${declaredMime}`)
  }

  const base64Data = file.data.slice(commaIdx + 1)
  const buffer = Buffer.from(base64Data, 'base64')

  if (buffer.length === 0) {
    throw new HttpsError('invalid-argument', 'Empty file')
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new HttpsError(
      'invalid-argument',
      `File exceeds ${Math.floor(MAX_UPLOAD_BYTES / 1024)}KB limit`
    )
  }

  const actualMime = detectMimeFromMagic(buffer)
  if (actualMime !== declaredMime) {
    throw new HttpsError('invalid-argument', 'File contents do not match declared type')
  }

  const downloadToken = randomUUID()
  const fileRef = bucket.file(storagePath)
  await fileRef.save(buffer, {
    metadata: {
      contentType: actualMime,
      metadata: {
        firebaseStorageDownloadTokens: downloadToken
      }
    }
  })

  const url = `${storageUrlBase(storagePath)}?alt=media&token=${downloadToken}`

  return {
    fileName: file.name,
    storagePath,
    url
  }
}

// 영수증 업로드
export const uploadReceiptsV2 = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Must be logged in')
  }

  const { files, committee, projectId } = request.data as {
    files: FileInput[]
    committee: string
    projectId?: string
  }
  if (!files || files.length === 0) {
    throw new HttpsError('invalid-argument', 'No files provided')
  }

  const target = await assertCanUploadToProject(request.auth.uid, projectId, committee)

  const results: UploadResult[] = []
  for (const file of files) {
    const safeName = sanitizeFilename(file.name)
    const storagePath = `receipts/${target.projectId}/${target.committee}/${Date.now()}_${safeName}`
    results.push(await uploadFileToStorage(file, storagePath))
  }
  return results
})

// 통장사본 업로드
export const uploadBankBookV2 = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Must be logged in')
  }

  const { file } = request.data as { file: FileInput }
  if (!file) {
    throw new HttpsError('invalid-argument', 'No file provided')
  }

  // Delete the old bank book file. bankBookPath lives in a doc the user can write,
  // so only a path inside the caller's own bankbook folder is ever deleted.
  const userDoc = await admin.firestore().doc(`users/${request.auth.uid}`).get()
  const oldPath = userDoc.data()?.bankBookPath
  if (isOwnBankBookPath(request.auth.uid, oldPath) && !(await isReferencedBySettlement(oldPath))) {
    try {
      await bucket.file(oldPath).delete()
    } catch {
      // Ignore if file already deleted
    }
  }

  const storagePath = `bankbook/${request.auth.uid}/${Date.now()}_${sanitizeFilename(file.name)}`
  return await uploadFileToStorage(file, storagePath)
})

// 업체 통장사본 업로드
export const uploadVendorBankBook = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Must be logged in')
  }

  const { file } = request.data as { file: FileInput }
  if (!file) {
    throw new HttpsError('invalid-argument', 'No file provided')
  }

  // No old-file deletion — vendor bank books are per-request, not per-user
  const storagePath = `vendor-bankbook/${request.auth.uid}/${Date.now()}_${sanitizeFilename(file.name)}`
  return await uploadFileToStorage(file, storagePath)
})

// 경로맵 업로드
export const uploadRouteMap = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Must be logged in')
  }

  const { file, committee, projectId } = request.data as {
    file: FileInput
    committee: string
    projectId: string
  }
  if (!file) {
    throw new HttpsError('invalid-argument', 'No file provided')
  }

  const target = await assertCanUploadToProject(request.auth.uid, projectId, committee)
  const storagePath = `routemaps/${target.projectId}/${target.committee}/${Date.now()}_route.png`
  return await uploadFileToStorage(file, storagePath)
})

const RESUBMITTABLE_STATUSES = new Set(['rejected', 'cancelled', 'force_rejected'])

// Delete route map files of a request the caller has replaced by a resubmission.
// Only paths that this request's own items reference can be deleted, and only once
// the request is in a terminal state — route maps of a live request are evidence.
export const deleteStorageFiles = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Must be logged in')
  }
  const { requestId, paths } = request.data as { requestId?: unknown; paths?: unknown }
  if (!requestId || typeof requestId !== 'string') {
    throw new HttpsError('invalid-argument', 'requestId is required')
  }
  if (!Array.isArray(paths) || paths.length === 0) return { deleted: 0 }

  const snap = await admin.firestore().doc(`requests/${requestId}`).get()
  const data = snap.data()
  if (!data || data.requestedBy?.uid !== request.auth.uid) {
    throw new HttpsError('permission-denied', 'Not authorized to delete these files')
  }
  if (!RESUBMITTABLE_STATUSES.has(data.status)) {
    throw new HttpsError('failed-precondition', 'Request is still in progress')
  }

  const owned = new Set(routeMapPathsOf(data.items))
  const safePaths = [...new Set(paths)].filter(
    (p): p is string => typeof p === 'string' && owned.has(p)
  )
  await Promise.all(
    safePaths.map((p) =>
      bucket
        .file(p)
        .delete()
        .catch(() => {})
    )
  )
  return { deleted: safePaths.length }
})

async function uidsWithProjectRoles(
  projectId: string | undefined | null,
  roles: string[]
): Promise<{ uid: string; role: string }[]> {
  if (!projectId) return []
  const db = admin.firestore()
  const projDoc = await db.doc(`projects/${projectId}`).get()
  const data = projDoc.data() ?? {}
  const result: { uid: string; role: string }[] = []

  for (const [uid, r] of Object.entries((data.memberRoles ?? {}) as Record<string, string>)) {
    if (roles.includes(r)) result.push({ uid, role: r })
  }

  return result
}

/** 닫힌 프로젝트(closedAt 설정됨)는 알림 및 정산 관련 처리를 모두 중단한다. */
function isProjectClosedData(data: FirebaseFirestore.DocumentData | undefined): boolean {
  return data?.closedAt != null
}

async function isProjectClosed(projectId: string | undefined | null): Promise<boolean> {
  if (!projectId) return false
  const snap = await admin.firestore().doc(`projects/${projectId}`).get()
  return isProjectClosedData(snap.data())
}

/**
 * 호출자의 이 프로젝트 내 유효 역할. super_admin 은 모든 프로젝트에서, 시스템 관리자는
 * 멤버인 프로젝트에서 admin 으로 승격된다 — 클라이언트의 useProjectRole 및
 * firestore.rules 의 callerProjectRole 과 같은 규칙이다.
 */
async function callerProjectRole(
  projectId: string | undefined | null,
  uid: string
): Promise<string | null> {
  const db = admin.firestore()
  const userDoc = await db.doc(`users/${uid}`).get()
  const systemRole = userDoc.data()?.systemRole
  if (systemRole === 'super_admin') return 'admin'
  if (!projectId) return null
  const projDoc = await db.doc(`projects/${projectId}`).get()
  return resolveProjectRole(systemRole, projDoc.data()?.memberRoles, uid)
}

function getSystemRole(d: FirebaseFirestore.DocumentData | undefined): string | null {
  if (!d) return null
  return d.systemRole ?? null
}

async function assertCanReadStoragePath(uid: string, storagePath: string): Promise<void> {
  // ".." is rejected only as a whole segment: sanitized filenames may legitimately contain it.
  const segments = storagePath.split('/')
  if (storagePath.startsWith('/') || segments.some((s) => s === '..')) {
    throw new HttpsError('invalid-argument', 'Invalid storage path')
  }
  const db = admin.firestore()
  const bankBookOwner = storagePath.match(/^(?:vendor-)?bankbook\/([^/]+)\//)?.[1]
  const [userDoc, projectsSnap, ownerRequestsSnap] = await Promise.all([
    db.doc(`users/${uid}`).get(),
    db.collection('projects').get(),
    bankBookOwner && bankBookOwner !== uid
      ? db
          .collection('requests')
          .where('requestedBy.uid', '==', bankBookOwner)
          .select('projectId')
          .get()
      : null
  ])
  const allowed = canReadStoragePath(
    {
      uid,
      systemRole: getSystemRole(userDoc.data()),
      projects: projectsSnap.docs.map((d) => ({
        id: d.id,
        memberRoles: (d.data()?.memberRoles ?? {}) as Record<string, string>
      })),
      ownerRequestProjectIds: ownerRequestsSnap?.docs.map((d) => d.get('projectId') as string)
    },
    storagePath
  )
  if (!allowed) {
    throw new HttpsError('permission-denied', 'Not authorized to read this file')
  }
}

async function assertCanUploadToProject(
  uid: string,
  projectId: unknown,
  committee: unknown
): Promise<{ projectId: string; committee: string }> {
  if (typeof projectId !== 'string' || !projectId || projectId.includes('/')) {
    throw new HttpsError('invalid-argument', 'projectId is required')
  }
  if (!isValidUploadTarget(await callerProjectRole(projectId, uid), committee)) {
    throw new HttpsError('permission-denied', 'Not a member of this conference')
  }
  return { projectId, committee }
}

// 파일 다운로드 프록시 (CORS 우회)
export const downloadFileV2 = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Must be logged in')
  }

  const { storagePath } = request.data as { storagePath: string }
  if (!storagePath || typeof storagePath !== 'string') {
    throw new HttpsError('invalid-argument', 'No storage path provided')
  }

  await assertCanReadStoragePath(request.auth.uid, storagePath)

  const fileRef = bucket.file(storagePath)
  const [exists] = await fileRef.exists()
  if (!exists) {
    throw new HttpsError('not-found', 'File not found')
  }

  const [buffer] = await fileRef.download()
  const [metadata] = await fileRef.getMetadata()

  return {
    data: buffer.toString('base64'),
    contentType: metadata.contentType || 'application/octet-stream',
    fileName: storagePath.split('/').pop() || 'file'
  }
})

// 삭제 즉시 리포트를 만들고, 복원되면 리포트를 지운다 (복원된 대회는 '지난 대회'가 아니므로).
export const onProjectDeletionChange = onDocumentUpdated('projects/{projectId}', async (event) => {
  const before = event.data?.before.data()
  const after = event.data?.after.data()
  if (!before || !after) return
  const projectId = event.params.projectId
  const db = admin.firestore()

  const wasDeleted = before.isActive === false && !!before.deletedAt
  const isDeleted = after.isActive === false && !!after.deletedAt

  if (!wasDeleted && isDeleted) {
    await archiveProjectSummary(db, projectId, after)
  } else if (wasDeleted && !isDeleted) {
    await db.doc(`projectSummaries/${projectId}`).delete()
  }
})

// Project admins can both edit memberRoles and soft-delete their project, so neither
// field can decide whose account the purge removes. Only a deletion made by a system
// admin records the member list, server-side, in a collection clients cannot write.
export const recordProjectPurgeScope = onDocumentUpdatedWithAuthContext(
  'projects/{projectId}',
  async (event) => {
    const before = event.data?.before.data()
    const after = event.data?.after.data()
    if (!before || !after) return
    const wasDeleted = before.isActive === false && !!before.deletedAt
    const isDeleted = after.isActive === false && !!after.deletedAt
    const ref = admin.firestore().doc(`projectPurgeScopes/${event.params.projectId}`)

    if (wasDeleted && !isDeleted) {
      await ref.delete()
      return
    }
    if (wasDeleted || !isDeleted) return

    // Client SDK writes carry the user's uid as authId; anything else has no users doc.
    const deleterUid = event.authId
    const deleter =
      deleterUid && !deleterUid.includes('/')
        ? await admin.firestore().doc(`users/${deleterUid}`).get()
        : null
    const role = getSystemRole(deleter?.data())
    if (role !== 'admin' && role !== 'super_admin') return
    await ref.set({
      memberUids: Object.keys(before.memberRoles ?? {}),
      deletedBy: deleterUid,
      recordedAt: FieldValue.serverTimestamp()
    })
  }
)

// 삭제 후 이 기간(일)이 지나면 상세 데이터를 영구 삭제한다. 프론트의 PROJECT_DELETION_GRACE_DAYS와 같아야 한다.
const PROJECT_PURGE_GRACE_DAYS = 10

// 삭제 후 유예 기간이 지난 프로젝트의 상세 데이터 자동 정리 (매일 실행). 리포트는 삭제 시점에 이미 보존됨.
export const cleanupDeletedProjects = onSchedule(
  { schedule: 'every 24 hours', timeoutSeconds: 540 },
  async () => {
    const db = admin.firestore()
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - PROJECT_PURGE_GRACE_DAYS)

    const snapshot = await db
      .collection('projects')
      .where('isActive', '==', false)
      .where('deletedAt', '<=', cutoff)
      .get()

    for (const projectDoc of snapshot.docs) {
      const projectId = projectDoc.id
      console.log(`Permanently deleting project: ${projectId}`)

      // The report is normally created at deletion time (onProjectDeletionChange). Only fall back
      // to archiving here (e.g. projects deleted before that trigger existed). If that fails we
      // skip the project so it is retried instead of losing the report.
      try {
        const existing = await db.doc(`projectSummaries/${projectId}`).get()
        if (!existing.exists) await archiveProjectSummary(db, projectId, projectDoc.data())
      } catch (err) {
        console.error(`Failed to archive summary for ${projectId}; skipping deletion`, err)
        continue
      }

      // Collect all storage paths to delete. The paths come from client-written
      // fields, so purgeablePathsOf keeps only those inside this project's folders
      // (and the requester's own vendor bank book folder).
      const storagePathSet = new Set<string>()

      // Delete requests + collect receipt, route map and vendor bank book paths
      const requests = await db.collection('requests').where('projectId', '==', projectId).get()
      for (const reqDoc of requests.docs) {
        for (const p of purgeablePathsOf(projectId, reqDoc.data())) storagePathSet.add(p)
      }
      for (let i = 0; i < requests.docs.length; i += 500) {
        const batch = db.batch()
        requests.docs.slice(i, i + 500).forEach((d) => batch.delete(d.ref))
        await batch.commit()
      }

      // Delete settlements + collect receipt paths
      const settlements = await db
        .collection('settlements')
        .where('projectId', '==', projectId)
        .get()
      for (const setDoc of settlements.docs) {
        const { receipts } = setDoc.data()
        for (const p of purgeablePathsOf(projectId, { receipts })) storagePathSet.add(p)
      }
      for (let i = 0; i < settlements.docs.length; i += 500) {
        const batch = db.batch()
        settlements.docs.slice(i, i + 500).forEach((d) => batch.delete(d.ref))
        await batch.commit()
      }

      // A vendor bank book lives in the requester's folder, not the project's, so a
      // request in another project may still point at it. This project's requests
      // are already deleted above; any remaining reference means "keep".
      const storagePaths: string[] = []
      for (const p of storagePathSet) {
        if (p.startsWith('vendor-bankbook/')) {
          const stillUsed = await db
            .collection('requests')
            .where('vendorBankBookPath', '==', p)
            .limit(1)
            .get()
          if (!stillUsed.empty) continue
        }
        storagePaths.push(p)
      }

      // Delete all collected storage files
      await Promise.all(
        storagePaths.map((p) =>
          bucket
            .file(p)
            .delete()
            .catch(() => {
              /* ignore missing */
            })
        )
      )

      // Delete entire receipts folder for this project (catch any orphaned files)
      const [orphanedFiles] = await bucket.getFiles({ prefix: `receipts/${projectId}/` })
      await Promise.all(
        orphanedFiles.map((f) =>
          f.delete().catch(() => {
            /* ignore */
          })
        )
      )

      // Delete orphaned route map files
      const [orphanedRouteMaps] = await bucket.getFiles({ prefix: `routemaps/${projectId}/` })
      await Promise.all(
        orphanedRouteMaps.map((f) =>
          f.delete().catch(() => {
            /* ignore */
          })
        )
      )

      // Members who exist only for this project leave with it (system admins stay), but
      // only those recorded when a system admin deleted it — see recordProjectPurgeScope.
      const scopeRef = db.doc(`projectPurgeScopes/${projectId}`)
      const scope = await scopeRef.get()
      const memberUids: string[] = scope.exists ? (scope.data()?.memberUids ?? []) : []
      const [allProjects, memberDocs] = await Promise.all([
        db.collection('projects').select('memberRoles').get(),
        Promise.all(memberUids.map((uid) => db.doc(`users/${uid}`).get()))
      ])
      const accounts = accountsToPurgeWithProject({
        projectId,
        memberUids,
        roles: Object.fromEntries(
          memberDocs.map((d) => [d.id, getSystemRole(d.data()) as SystemRole])
        ),
        otherProjects: allProjects.docs.map((d) => ({
          projectId: d.id,
          memberRoles: d.data().memberRoles
        }))
      })

      // Delete the project document together with its subcollections (opsBudgetInclusions)
      await db.recursiveDelete(projectDoc.ref)
      await scopeRef.delete()
      for (const uid of accounts) {
        try {
          await purgeUserAccount(uid)
        } catch (err) {
          console.error(`Failed to purge account ${uid} of project ${projectId}`, err)
        }
      }
      console.log(
        `Deleted project ${projectId}: ${requests.size} requests, ${settlements.size} settlements, ${storagePaths.length + orphanedFiles.length + orphanedRouteMaps.length} files, ${accounts.length} accounts`
      )
    }
  }
)

async function deleteStoragePrefix(prefix: string, keep: (path: string) => boolean = () => false) {
  const [files] = await bucket.getFiles({ prefix })
  await Promise.all(
    files
      .filter((f) => !keep(f.name))
      .map((f) =>
        f.delete().catch(() => {
          /* ignore missing */
        })
      )
  )
}

/**
 * Removes an account and everything that is only theirs: user doc, Auth user, project
 * memberships, personal bank book, and vendor bank books no remaining request uses.
 */
async function purgeUserAccount(uid: string) {
  const db = admin.firestore()
  const projects = await db.collection('projects').select('memberRoles').get()
  await Promise.all(
    projects.docs
      .filter((d) => (d.data().memberRoles ?? {})[uid] !== undefined)
      .map((d) => d.ref.update({ [`memberRoles.${uid}`]: FieldValue.delete() }))
  )

  const stillReferenced = new Set<string>()
  const ownRequests = await db
    .collection('requests')
    .where('requestedBy.uid', '==', uid)
    .select('vendorBankBookPath')
    .get()
  for (const r of ownRequests.docs) {
    const path = r.data().vendorBankBookPath
    if (typeof path === 'string') stillReferenced.add(path)
  }

  if (isSafeUid(uid)) {
    await deleteStoragePrefix(`bankbook/${uid}/`)
    await deleteStoragePrefix(`vendor-bankbook/${uid}/`, (path) => stillReferenced.has(path))
  }

  await db.doc(`users/${uid}`).delete()
  try {
    await admin.auth().deleteUser(uid)
  } catch (error) {
    if ((error as { code?: string }).code !== 'auth/user-not-found') {
      console.warn(`Auth account deletion failed for ${uid}:`, error)
    }
  }
}

function isSafeUid(uid: unknown): uid is string {
  return typeof uid === 'string' && /^[A-Za-z0-9_-]+$/.test(uid)
}

// 계정 삭제: super_admin 또는 시스템 admin
export const deleteUserAccount = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Must be logged in')
  }
  const { uid } = request.data as { uid: string }
  if (!isSafeUid(uid)) {
    throw new HttpsError('invalid-argument', 'User UID is required')
  }

  const db = admin.firestore()
  const [callerDoc, targetDoc] = await Promise.all([
    db.doc(`users/${request.auth.uid}`).get(),
    db.doc(`users/${uid}`).get()
  ])
  const denial = accountDeletionDenial({
    callerUid: request.auth.uid,
    callerRole: getSystemRole(callerDoc.data()) as SystemRole,
    targetUid: uid,
    targetRole: getSystemRole(targetDoc.data()) as SystemRole
  })
  if (denial) {
    throw new HttpsError('permission-denied', denial)
  }

  await purgeUserAccount(uid)
  console.log(`User ${uid} deleted by ${request.auth.uid}`)
  return { success: true }
})

/**
 * Douglas-Peucker line simplification for [lng, lat, lng, lat, ...] flat arrays.
 */
function simplifyPath(coords: number[], tolerance = 0.0001): number[] {
  const points: [number, number][] = []
  for (let i = 0; i < coords.length; i += 2) {
    points.push([coords[i], coords[i + 1]])
  }
  if (points.length <= 2) return coords

  function perpendicularDistance(
    pt: [number, number],
    lineStart: [number, number],
    lineEnd: [number, number]
  ): number {
    const dx = lineEnd[0] - lineStart[0]
    const dy = lineEnd[1] - lineStart[1]
    const mag = Math.sqrt(dx * dx + dy * dy)
    if (mag === 0) return Math.sqrt((pt[0] - lineStart[0]) ** 2 + (pt[1] - lineStart[1]) ** 2)
    const u = ((pt[0] - lineStart[0]) * dx + (pt[1] - lineStart[1]) * dy) / (mag * mag)
    const closestX = lineStart[0] + u * dx
    const closestY = lineStart[1] + u * dy
    return Math.sqrt((pt[0] - closestX) ** 2 + (pt[1] - closestY) ** 2)
  }

  function simplify(pts: [number, number][], tol: number): [number, number][] {
    if (pts.length <= 2) return pts
    let maxDist = 0
    let maxIdx = 0
    for (let i = 1; i < pts.length - 1; i++) {
      const d = perpendicularDistance(pts[i], pts[0], pts[pts.length - 1])
      if (d > maxDist) {
        maxDist = d
        maxIdx = i
      }
    }
    if (maxDist > tol) {
      const left = simplify(pts.slice(0, maxIdx + 1), tol)
      const right = simplify(pts.slice(maxIdx), tol)
      return [...left.slice(0, -1), ...right]
    }
    return [pts[0], pts[pts.length - 1]]
  }

  const simplified = simplify(points, tolerance)
  const result: number[] = []
  for (const [x, y] of simplified) {
    result.push(x, y)
  }
  return result
}

// --- Kakao Mobility distance calculation ---
export const calculateDistance = onCall({ secrets: [kakaoMobilityKey] }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Must be logged in')
  }

  const { origin, destination } = request.data as {
    origin: { lat: number; lng: number }
    destination: { lat: number; lng: number }
  }

  // The coordinates are interpolated into the request URL, so they must be numbers.
  const coords = [origin?.lat, origin?.lng, destination?.lat, destination?.lng]
  if (!coords.every((c) => typeof c === 'number' && Number.isFinite(c) && c !== 0)) {
    throw new HttpsError('invalid-argument', 'Origin and destination coordinates are required')
  }

  // Kakao Mobility uses longitude,latitude order
  // priority=DISTANCE: 환급 지침 기준 "거리우선" 경로 사용
  const url = `https://apis-navi.kakaomobility.com/v1/directions?origin=${origin.lng},${origin.lat}&destination=${destination.lng},${destination.lat}&priority=DISTANCE`

  const response = await fetch(url, {
    headers: {
      Authorization: `KakaoAK ${kakaoMobilityKey.value()}`
    }
  })

  if (!response.ok) {
    console.error('Kakao Mobility API error:', response.status, await response.text())
    throw new HttpsError('internal', 'Failed to calculate distance')
  }

  const data = (await response.json()) as {
    routes: {
      result_code: number
      summary: { distance: number }
      sections: { roads: { vertexes: number[] }[] }[]
    }[]
  }
  const routes = data.routes
  if (!routes || routes.length === 0 || routes[0].result_code !== 0) {
    throw new HttpsError('not-found', 'No route found')
  }

  const distanceMeters = routes[0].summary.distance

  // Extract route path coordinates [lng, lat, lng, lat, ...]
  const routePath: number[] = []
  for (const section of routes[0].sections) {
    for (const road of section.roads) {
      routePath.push(...road.vertexes)
    }
  }

  return { distanceMeters, routePath: simplifyPath(routePath) }
})

interface SplitCorporateCardInput {
  requestId: string
  corporateItemIndexes: number[]
  corporateReceiptPaths: string[]
}

/**
 * 제출된 신청서의 일부 항목을 법인카드 신청서로 분리한다.
 *
 * 클라이언트에서 직접 못 하는 이유: firestore.rules 의 create 는
 * `requestedBy.uid == request.auth.uid` 를 요구하므로 admin 이 원 신청자 이름으로
 * 문서를 만들 수 없고, update 는 모든 전이가 affectedKeys().hasOnly() 로 잠겨 있어
 * `items` 를 어떤 경로로도 수정할 수 없다.
 *
 * 금액은 클라이언트에서 받지 않는다. 서버가 원본 문서에서 직접 재계산한다.
 */
export const splitCorporateCardRequest = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Must be logged in')
  const uid = request.auth.uid

  const { requestId, corporateItemIndexes, corporateReceiptPaths } =
    request.data as SplitCorporateCardInput

  if (!requestId || typeof requestId !== 'string') {
    throw new HttpsError('invalid-argument', 'requestId is required')
  }
  if (!Array.isArray(corporateItemIndexes) || !Array.isArray(corporateReceiptPaths)) {
    throw new HttpsError(
      'invalid-argument',
      'corporateItemIndexes and corporateReceiptPaths must be arrays'
    )
  }

  const db = admin.firestore()
  const reqRef = db.doc(`requests/${requestId}`)
  // 새 법인카드 문서 ref 는 트랜잭션 밖에서 만든다 — 경합 시 Firestore 가 콜백을
  // 재시도할 수 있는데, 안에서 만들면 재시도마다 새 id 가 발급되어 버린다.
  const newRef = db.collection('requests').doc()

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(reqRef)
    if (!snap.exists) throw new HttpsError('not-found', 'Request not found')
    const data = snap.data()!

    // 권한 확인을 상태/유형 확인보다 먼저 한다 — 그렇지 않으면 프로젝트에 아무 역할도
    // 없는 사용자도 임의의 requestId 로 상태와 법인카드 여부를 알아낼 수 있다.
    // 역할 조회는 일반 읽기로 남긴다 — 멤버십은 스냅샷 격리가 필요 없고, 트랜잭션에
    // 넣으면 경합 범위만 불필요하게 넓어진다.
    const role = await callerProjectRole(data.projectId, uid)
    if (!canSplitRequest(role, data.committee)) {
      throw new HttpsError('permission-denied', 'SPLIT_FORBIDDEN')
    }

    // 닫힌 프로젝트는 규칙상 읽기 전용이다. Admin SDK 는 규칙을 우회하므로 여기서 막는다.
    if (await isProjectClosed(data.projectId)) {
      throw new HttpsError('failed-precondition', 'SPLIT_PROJECT_CLOSED')
    }

    if (data.status !== 'pending' && data.status !== 'reviewed') {
      throw new HttpsError('failed-precondition', 'SPLIT_STATUS_NOT_ALLOWED')
    }
    if (data.isCorporateCard === true) {
      throw new HttpsError('failed-precondition', 'SPLIT_ALREADY_CORPORATE_CARD')
    }
    if (data.isVendorRequest === true) {
      throw new HttpsError('failed-precondition', 'SPLIT_VENDOR_NOT_ALLOWED')
    }

    // 운영예산 편입 항목은 {requestId, itemIndex} 로 신청서를 참조한다. 분리는 items
    // 인덱스를 밀어버리므로 편입이 하나라도 있으면 거부한다.
    const inclusionsQuery = db
      .collection(`projects/${data.projectId}/opsBudgetInclusions`)
      .where('requestId', '==', requestId)
      .limit(1)
    const inclusions = await tx.get(inclusionsQuery)
    if (!inclusions.empty) {
      throw new HttpsError('failed-precondition', 'SPLIT_OPS_BUDGET_INCLUDED')
    }

    // IIFE 로 감싼다 — try 범위를 splitCorporateCard 호출 하나로 좁게 유지하고,
    // 그 안에서 던져진 검증 에러를 던진 지점에서 바로 HttpsError 로 변환하기 위함이다.
    const split = (() => {
      try {
        return splitCorporateCard({
          items: data.items ?? [],
          receipts: data.receipts ?? [],
          receiptDisplaySizes: data.receiptDisplaySizes,
          corporateItemIndexes,
          corporateReceiptPaths
        })
      } catch (e) {
        if (e instanceof SplitValidationError) throw new HttpsError('invalid-argument', e.reason)
        throw e
      }
    })()

    // 원본: 남은 항목만 남기고 결재 상태를 pending 으로 되돌린다. 금액이 바뀌면
    // 승인 권한 기준(directorApprovalThreshold)도 바뀌므로 재검토를 강제한다.
    const originalUpdate: Record<string, unknown> = {
      items: split.original.items,
      receipts: split.original.receipts,
      totalAmount: split.original.totalAmount,
      totalAmountUsd:
        split.original.totalAmountUsd !== undefined
          ? split.original.totalAmountUsd
          : FieldValue.delete(),
      status: 'pending',
      reviewedBy: null,
      reviewedAt: null,
      approvedBy: null,
      approvedAt: null,
      approvalSignature: null,
      rejectionReason: null
    }
    if (split.original.receiptDisplaySizes !== undefined) {
      originalUpdate.receiptDisplaySizes = split.original.receiptDisplaySizes
    }
    tx.update(reqRef, originalUpdate)

    // 신규: 신원 필드만 복사한다. isVendorRequest/vendorBankBook* 는 복사하지 않는다 —
    // 신청 유형은 일반/거래처/법인카드 중 하나만 고르는 배타적 선택이고, 법인카드로
    // 결제된 부분은 업체에 송금되지 않는다.
    const corporateDoc: Record<string, unknown> = {
      projectId: data.projectId,
      requestedBy: data.requestedBy,
      requestedBySignature: data.requestedBySignature ?? null,
      committee: data.committee,
      session: data.session,
      date: data.date,
      payee: data.payee,
      phone: data.phone,
      bankName: data.bankName ?? '',
      bankAccount: data.bankAccount ?? '',
      comments: data.comments ?? '',
      items: split.corporate.items,
      receipts: split.corporate.receipts,
      totalAmount: split.corporate.totalAmount,
      isCorporateCard: true,
      status: 'pending',
      reviewedBy: null,
      reviewedAt: null,
      approvedBy: null,
      approvedAt: null,
      approvalSignature: null,
      rejectionReason: null,
      settlementId: null,
      originalRequestId: null,
      splitFromRequestId: requestId,
      createdAt: FieldValue.serverTimestamp()
    }
    if (split.corporate.totalAmountUsd !== undefined) {
      corporateDoc.totalAmountUsd = split.corporate.totalAmountUsd
    }
    if (split.corporate.receiptDisplaySizes !== undefined) {
      corporateDoc.receiptDisplaySizes = split.corporate.receiptDisplaySizes
    }
    tx.set(newRef, corporateDoc)
  })

  return { originalId: requestId, corporateCardId: newRef.id }
})

// --- Email Notification Functions ---

const COMMITTEE_LABELS: Record<string, string> = {
  operations: '운영위원회',
  preparation: '준비위원회'
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function formatCurrency(amount: number, amountUsd?: number): string {
  const parts: string[] = []
  if (amount > 0) parts.push(amount.toLocaleString('ko-KR') + '원')
  if (amountUsd && amountUsd > 0) {
    parts.push(
      '$' +
        amountUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    )
  }
  if (parts.length === 0) return '0원'
  return parts.join(' + ')
}

function formatDate(date: Date | admin.firestore.Timestamp | null): string {
  if (!date) return '-'
  const d = date instanceof Date ? date : date.toDate()
  return d.toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

// 신청서 생성 시 → 해당 위원회 재정 담당자에게 검토 요청 알림
export const onRequestCreated = onDocumentCreated(
  {
    document: 'requests/{requestId}',
    secrets: [gmailUser, gmailAppPassword]
  },
  async (event) => {
    const data = event.data?.data()
    if (!data) return

    // 합계는 클라이언트가 쓴 값이다. 승인 권한 기준과 예산 집계가 이 값을 쓰므로
    // items 와 다르면 서버가 바로잡는다 (보안 규칙으로는 배열 합을 검증할 수 없다).
    const correction = totalsCorrection(data)
    if (correction && event.data) {
      console.warn('Request totals did not match items; correcting', {
        requestId: event.params.requestId,
        stored: { totalAmount: data.totalAmount, totalAmountUsd: data.totalAmountUsd ?? null },
        corrected: correction
      })
      await event.data.ref.update({
        totalAmount: correction.totalAmount,
        totalAmountUsd: correction.totalAmountUsd ?? FieldValue.delete()
      })
    }

    const committee = data.committee as string
    const totalAmount = correction ? correction.totalAmount : (data.totalAmount as number)
    const totalAmountUsd = correction
      ? correction.totalAmountUsd
      : (data.totalAmountUsd as number | undefined)
    const requestedBy = data.requestedBy as { name: string; email: string }
    const payee = data.payee as string
    const projectId = data.projectId as string

    if (await isProjectClosed(projectId)) {
      console.log('Project closed, skipping new request notification:', projectId)
      return
    }

    // Find finance reviewers for this committee (project-scoped)
    const db = admin.firestore()
    const reviewerRoles =
      committee === 'operations' ? ['finance_ops', 'finance_prep'] : ['finance_prep']

    const recipients = await uidsWithProjectRoles(projectId, reviewerRoles)

    if (recipients.length === 0) {
      console.log('No finance reviewers found for committee:', committee)
      return
    }

    const transporter = createTransporter()
    const committeeLabel = COMMITTEE_LABELS[committee] || committee

    const recipientDocs = await Promise.all(recipients.map((r) => db.doc(`users/${r.uid}`).get()))
    for (const userDoc of recipientDocs) {
      const user = userDoc.data()
      const email = user?.email as string | undefined
      if (!email) continue

      try {
        await transporter.sendMail({
          from: `지불/환불 시스템 <${gmailUser.value()}>`,
          to: email,
          subject: `[지불/환불] 새 신청서 검토 요청 (${committeeLabel})`,
          html: `
            <div style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
              <h2 style="color: #2563eb; margin-bottom: 16px;">새 신청서가 접수되었습니다</h2>
              <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
                <tr><td style="padding: 8px 0; color: #6b7280;">위원회</td><td style="padding: 8px 0;">${committeeLabel}</td></tr>
                <tr><td style="padding: 8px 0; color: #6b7280;">신청자</td><td style="padding: 8px 0;">${escapeHtml(payee)} (${escapeHtml(requestedBy.name)})</td></tr>
                <tr><td style="padding: 8px 0; color: #6b7280;">신청 금액</td><td style="padding: 8px 0; font-weight: 600;">${formatCurrency(totalAmount, totalAmountUsd)}</td></tr>
              </table>
              <p style="margin-top: 20px;"><a href="${APP_URL}/admin/requests" style="display: inline-block; padding: 10px 20px; background-color: #2563eb; color: white; text-decoration: none; border-radius: 6px; font-size: 14px;">신청서 검토하기</a></p>
            </div>
          `
        })
        console.log(`New request notification sent to ${email}`)
      } catch (error) {
        console.error(`Failed to send new request notification to ${email}:`, error)
      }
    }
  }
)

// 대기 사용자가 프로젝트 가입을 요청하면 그 프로젝트의 admin 에게 알림
export const onJoinRequestChanged = onDocumentUpdated(
  {
    document: 'users/{uid}',
    secrets: [gmailUser, gmailAppPassword]
  },
  async (event) => {
    const before = event.data?.before.data()
    const after = event.data?.after.data()
    const projectId = newJoinRequest(before, after)
    if (!projectId || !after) return

    const db = admin.firestore()
    const projSnap = await db.doc(`projects/${projectId}`).get()
    const project = projSnap.data()
    if (!projSnap.exists || !project || project.isActive === false || project.deletedAt) {
      console.log('Join request notification skipped: project missing or deleted', {
        uid: event.params.uid,
        projectId
      })
      return
    }
    if (isProjectClosedData(project)) {
      console.log('Join request notification skipped: project closed', {
        uid: event.params.uid,
        projectId
      })
      return
    }

    const [superAdminSnap, systemAdminSnap] = await Promise.all([
      db.collection('users').where('systemRole', '==', 'super_admin').get(),
      db.collection('users').where('systemRole', '==', 'admin').get()
    ])
    const superAdminUids = new Set(superAdminSnap.docs.map((d) => d.id))
    // 시스템 관리자는 멤버인 대회에서 관리자이므로 가입 승인 알림도 받는다.
    const recipientUids = resolvePendingSignupRecipients(
      projectId,
      (project.memberRoles ?? {}) as Record<string, string>,
      superAdminSnap.docs.map((d) => d.id),
      systemAdminSnap.docs.map((d) => d.id)
    )

    // 요청자 본인은 수신자에서 제외한다.
    const targets = recipientUids.filter((uid) => uid !== event.params.uid)
    if (targets.length === 0) {
      console.error('No recipient for join request notification', {
        uid: event.params.uid,
        projectId
      })
      return
    }

    const transporter = createTransporter()
    const projectName = (project.name as string) || '(이름 없음)'
    const name = (after.displayName as string) || (after.name as string) || '(이름 미입력)'
    const email = (after.email as string) || '-'

    const recipientDocs = await Promise.all(targets.map((uid) => db.doc(`users/${uid}`).get()))
    // super_admin 은 버튼 링크가 달라 그룹을 나눠 보낸다.
    for (const userDoc of recipientDocs) {
      const to = userDoc.data()?.email as string | undefined
      if (!to) continue
      const linkPath = joinRequestLinkPath(superAdminUids.has(userDoc.id))

      try {
        await transporter.sendMail({
          from: `지불/환불 시스템 <${gmailUser.value()}>`,
          to,
          subject: `[지불/환불] ${projectName} 가입 요청`,
          html: `
            <div style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
              <h2 style="color: #002c5f; margin-bottom: 16px;">&lsquo;${escapeHtml(projectName)}&rsquo;에 가입 요청이 왔습니다</h2>
              <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
                <tr><td style="padding: 8px 0; color: #6b7280;">대회</td><td style="padding: 8px 0;">${escapeHtml(projectName)}</td></tr>
                <tr><td style="padding: 8px 0; color: #6b7280;">이름</td><td style="padding: 8px 0;">${escapeHtml(name)}</td></tr>
                <tr><td style="padding: 8px 0; color: #6b7280;">이메일</td><td style="padding: 8px 0;">${escapeHtml(email)}</td></tr>
              </table>
              <p style="color: #6b7280; font-size: 13px;">사용자 관리 화면에서 이 요청을 승인하면 대회 멤버로 추가됩니다.</p>
              <p style="color: #6b7280; font-size: 13px;">${joinRequestSwitchHint(escapeHtml(projectName))}</p>
              <p style="margin-top: 20px;"><a href="${APP_URL}${linkPath}" style="display: inline-block; padding: 10px 20px; background-color: #002c5f; color: white; text-decoration: none; border-radius: 6px; font-size: 14px;">가입 요청 확인</a></p>
            </div>
          `
        })
        console.log(`Join request notification sent to ${to}`)
      } catch (error) {
        console.error(`Failed to send join request notification to ${to}:`, error)
      }
    }
  }
)

function buildStatusChangeEmail(
  data: Record<string, unknown>,
  newStatus: string,
  requestId?: string
): { subject: string; html: string } {
  const totalAmount = data.totalAmount as number
  const totalAmountUsd = data.totalAmountUsd as number | undefined
  const approvedBy = data.approvedBy as { name: string } | null
  const rejectionReason = data.rejectionReason as string | null
  const approvedAt = data.approvedAt as admin.firestore.Timestamp | null

  if (newStatus === 'approved') {
    return {
      subject: '[지불/환불] 신청서가 승인되었습니다',
      html: `
        <div style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #16a34a; margin-bottom: 16px;">신청서가 승인되었습니다</h2>
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
            <tr><td style="padding: 8px 0; color: #6b7280;">신청 금액</td><td style="padding: 8px 0; font-weight: 600;">${formatCurrency(totalAmount, totalAmountUsd)}</td></tr>
            <tr><td style="padding: 8px 0; color: #6b7280;">승인자</td><td style="padding: 8px 0;">${approvedBy ? escapeHtml(approvedBy.name) : '-'}</td></tr>
            <tr><td style="padding: 8px 0; color: #6b7280;">승인 일시</td><td style="padding: 8px 0;">${formatDate(approvedAt)}</td></tr>
          </table>
          <p style="margin-top: 20px;"><a href="${APP_URL}/request/${requestId || ''}" style="display: inline-block; padding: 10px 20px; background-color: #16a34a; color: white; text-decoration: none; border-radius: 6px; font-size: 14px;">상세 내역 확인하기</a></p>
        </div>
      `
    }
  }

  if (newStatus === 'rejected') {
    return {
      subject: '[지불/환불] 신청서가 반려되었습니다',
      html: `
        <div style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #dc2626; margin-bottom: 16px;">신청서가 반려되었습니다</h2>
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
            <tr><td style="padding: 8px 0; color: #6b7280;">신청 금액</td><td style="padding: 8px 0; font-weight: 600;">${formatCurrency(totalAmount, totalAmountUsd)}</td></tr>
            <tr><td style="padding: 8px 0; color: #6b7280;">반려 사유</td><td style="padding: 8px 0; color: #dc2626;">${rejectionReason ? escapeHtml(rejectionReason) : '-'}</td></tr>
          </table>
          <p style="margin-top: 20px;"><a href="${APP_URL}/request/${requestId || ''}" style="display: inline-block; padding: 10px 20px; background-color: #dc2626; color: white; text-decoration: none; border-radius: 6px; font-size: 14px;">상세 내역 확인하기</a></p>
        </div>
      `
    }
  }

  // force_rejected
  return {
    subject: '[지불/환불] 승인된 신청서가 반려되었습니다',
    html: `
      <div style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
        <h2 style="color: #ea580c; margin-bottom: 16px;">승인된 신청서가 반려되었습니다</h2>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
          <tr><td style="padding: 8px 0; color: #6b7280;">신청 금액</td><td style="padding: 8px 0; font-weight: 600;">${formatCurrency(totalAmount, totalAmountUsd)}</td></tr>
          <tr><td style="padding: 8px 0; color: #6b7280;">반려 사유</td><td style="padding: 8px 0; color: #ea580c;">${rejectionReason ? escapeHtml(rejectionReason) : '-'}</td></tr>
        </table>
        <p style="margin-top: 20px;"><a href="${APP_URL}/request/${requestId || ''}" style="display: inline-block; padding: 10px 20px; background-color: #ea580c; color: white; text-decoration: none; border-radius: 6px; font-size: 14px;">상세 내역 확인하기</a></p>
      </div>
    `
  }
}

// 신청서 상태 변경 시 이메일 알림
export const onRequestStatusChange = onDocumentUpdated(
  {
    document: 'requests/{requestId}',
    secrets: [gmailUser, gmailAppPassword]
  },
  async (event) => {
    const before = event.data?.before.data()
    const after = event.data?.after.data()
    if (!before || !after) return

    const oldStatus = before.status as string
    const newStatus = after.status as string

    if (await isProjectClosed(after.projectId as string | undefined)) {
      console.log('Project closed, skipping status change notification:', event.params?.requestId)
      return
    }

    const db = admin.firestore()
    const transporter = createTransporter()

    // 1) pending → reviewed: 해당 위원회 승인자에게 승인 요청 알림
    if (oldStatus === 'pending' && newStatus === 'reviewed') {
      const committee = after.committee as string
      const totalAmount = after.totalAmount as number
      const totalAmountUsd = after.totalAmountUsd as number | undefined
      const payee = after.payee as string
      const requestedByUid = (after.requestedBy as { uid: string }).uid
      const committeeLabel = COMMITTEE_LABELS[committee] || committee
      const reqId = event.params?.requestId || ''
      const projectId = after.projectId as string

      // 신청자의 역할 확인 (위원장이 신청한 건은 executive만 승인 가능)
      const projectSnap = await db.doc(`projects/${projectId}`).get()
      const requesterRole =
        (projectSnap.data()?.memberRoles?.[requestedByUid] as string | undefined) ?? 'user'
      const isDirectorRequest =
        requesterRole === 'session_director' || requesterRole === 'logistic_admin'

      let approverRoles: string[]
      if (isDirectorRequest) {
        // 위원장이 신청한 건 → executive만 승인 가능
        approverRoles = ['executive']
      } else {
        approverRoles =
          committee === 'operations'
            ? ['approver_ops', 'session_director', 'executive']
            : ['approver_prep', 'logistic_admin', 'executive']
      }

      const recipients = await uidsWithProjectRoles(projectId, approverRoles)
      const recipientDocs = await Promise.all(recipients.map((r) => db.doc(`users/${r.uid}`).get()))

      for (const userDoc of recipientDocs) {
        const user = userDoc.data()
        const email = user?.email as string | undefined
        if (!email) continue

        try {
          await transporter.sendMail({
            from: `지불/환불 시스템 <${gmailUser.value()}>`,
            to: email,
            subject: `[지불/환불] 승인 요청 (${committeeLabel})`,
            html: `
              <div style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
                <h2 style="color: #16a34a; margin-bottom: 16px;">검토 완료 — 승인이 필요합니다</h2>
                <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
                  <tr><td style="padding: 8px 0; color: #6b7280;">위원회</td><td style="padding: 8px 0;">${committeeLabel}</td></tr>
                  <tr><td style="padding: 8px 0; color: #6b7280;">신청자</td><td style="padding: 8px 0;">${escapeHtml(payee)}</td></tr>
                  <tr><td style="padding: 8px 0; color: #6b7280;">신청 금액</td><td style="padding: 8px 0; font-weight: 600;">${formatCurrency(totalAmount, totalAmountUsd)}</td></tr>
                </table>
                <p style="margin-top: 20px;"><a href="${APP_URL}/request/${reqId}" style="display: inline-block; padding: 10px 20px; background-color: #16a34a; color: white; text-decoration: none; border-radius: 6px; font-size: 14px;">신청서 승인하기</a></p>
              </div>
            `
          })
          console.log(`Approval request notification sent to ${email}`)
        } catch (error) {
          console.error(`Failed to send approval notification to ${email}:`, error)
        }
      }
      return
    }

    if (newStatus === 'cancelled') return

    // 2) 신청자에게 알림: reviewed→approved, pending|reviewed→rejected, approved→force_rejected
    const shouldNotifyRequester =
      (oldStatus === 'reviewed' && newStatus === 'approved') ||
      ((oldStatus === 'pending' || oldStatus === 'reviewed') && newStatus === 'rejected') ||
      (oldStatus === 'approved' && newStatus === 'force_rejected')

    if (!shouldNotifyRequester) return

    const requestedBy = after.requestedBy as { email: string; name: string } | undefined
    if (!requestedBy?.email) {
      console.warn('No requestedBy email found, skipping notification')
      return
    }

    const requestId = event.params?.requestId || ''
    const { subject, html } = buildStatusChangeEmail(after, newStatus, requestId)

    try {
      await transporter.sendMail({
        from: `지불/환불 시스템 <${gmailUser.value()}>`,
        to: requestedBy.email,
        subject,
        html
      })
      console.log(`Status change email sent to ${requestedBy.email} (${oldStatus}→${newStatus})`)
    } catch (error) {
      console.error('Failed to send status change email:', error)
    }
  }
)

function buildWeeklyDigestEmail(
  userName: string,
  projectName: string,
  sections: { label: string; count: number }[]
): { subject: string; html: string } {
  const totalCount = sections.reduce((sum, s) => sum + s.count, 0)
  const sectionHtml = sections
    .filter((s) => s.count > 0)
    .map((s) => `<li>${s.label}: <strong>${s.count}건</strong></li>`)
    .join('')

  return {
    subject: `[지불/환불] ${projectName} 처리 대기 ${totalCount}건`,
    html: `
      <div style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
        <h2 style="color: #2563eb; margin-bottom: 16px;">주간 처리 현황</h2>
        <p style="margin-bottom: 8px; color: #6b7280;">대회: <strong>${escapeHtml(projectName)}</strong></p>
        <p style="margin-bottom: 16px;">${escapeHtml(userName)}님, 처리가 필요한 건이 있습니다.</p>
        <ul style="margin-bottom: 20px; padding-left: 20px;">${sectionHtml}</ul>
        <p style="margin-top: 20px;"><a href="${APP_URL}/admin/requests" style="display: inline-block; padding: 10px 20px; background-color: #2563eb; color: white; text-decoration: none; border-radius: 6px; font-size: 14px;">확인하기</a></p>
      </div>
    `
  }
}

// 매주 일요일 09:00 KST 처리 대기 알림 (프로젝트별로 별도 메일 발송)
export const weeklyApproverDigest = onSchedule(
  {
    // UTC 일요일 00:00 = KST 일요일 09:00 (한국은 DST 없음).
    schedule: 'every sunday 00:00',
    timeZone: 'UTC',
    secrets: [gmailUser, gmailAppPassword]
  },
  async () => {
    const db = admin.firestore()

    const relevantRoles = [
      'finance_ops',
      'finance_prep',
      'approver_ops',
      'approver_prep',
      'session_director',
      'logistic_admin',
      'executive'
    ]

    // 비활성/삭제/닫힌 프로젝트는 제외
    const projectsSnap = await db.collection('projects').get()
    const activeProjectDocs = projectsSnap.docs.filter((p) => {
      const data = p.data()
      return data.isActive !== false && !data.deletedAt && !isProjectClosedData(data)
    })
    if (activeProjectDocs.length === 0) {
      console.log('No active projects')
      return
    }

    // super_admin은 개별 신청/상태변경 알림은 받지 않지만, 주간 다이제스트는 받음
    const superSnap = await db.collection('users').where('systemRole', '==', 'super_admin').get()
    const superUids = superSnap.docs.map((d) => d.id)

    const transporter = createTransporter()
    const userCache = new Map<string, { email?: string; name: string }>()
    const getUser = async (uid: string) => {
      let cached = userCache.get(uid)
      if (!cached) {
        const data = (await db.doc(`users/${uid}`).get()).data()
        cached = {
          email: data?.email as string | undefined,
          name: (data?.displayName || data?.name || '') as string
        }
        userCache.set(uid, cached)
      }
      return cached
    }

    for (const projDoc of activeProjectDocs) {
      const projectId = projDoc.id
      const projectData = projDoc.data()
      const projectName = (projectData.name as string | undefined) || projectId

      // 이 프로젝트 멤버 중 수신자 (uid -> 프로젝트 내 역할, 관련 역할이 없는 super_admin 멤버는 'admin')
      const recipientMap = new Map<string, string>()
      for (const [uid, role] of Object.entries(
        (projectData.memberRoles ?? {}) as Record<string, string>
      )) {
        if (relevantRoles.includes(role)) recipientMap.set(uid, role)
      }
      // super_admin도 해당 프로젝트 멤버인 경우에만 수신 (속하지 않은 프로젝트 알림 제외)
      const memberRoles = (projectData.memberRoles ?? {}) as Record<string, string>
      for (const uid of superUids) {
        if (memberRoles[uid] != null && !recipientMap.has(uid)) recipientMap.set(uid, 'admin')
      }
      if (recipientMap.size === 0) continue

      const [pendingSnap, reviewedSnap, approvedSnap] = await Promise.all(
        (['pending', 'reviewed', 'approved'] as const).map((status) =>
          db
            .collection('requests')
            .where('projectId', '==', projectId)
            .where('status', '==', status)
            .get()
        )
      )
      const byCommittee = (docs: FirebaseFirestore.QueryDocumentSnapshot[], committee: string) =>
        docs.filter((d) => d.data().committee === committee).length

      const opsPendingCount = byCommittee(pendingSnap.docs, 'operations')
      const prepPendingCount = byCommittee(pendingSnap.docs, 'preparation')
      const opsReviewedCount = byCommittee(reviewedSnap.docs, 'operations')
      const prepReviewedCount = byCommittee(reviewedSnap.docs, 'preparation')
      const totalReviewedCount = reviewedSnap.size
      const totalApprovedUnsettledCount = approvedSnap.size

      for (const [uid, role] of recipientMap) {
        const { email, name } = await getUser(uid)
        if (!email) continue

        const sections: { label: string; count: number }[] = []

        if (role === 'finance_ops') {
          // 운영위 재정: 운영위 검토 대상
          sections.push({ label: '운영위 검토 대기', count: opsPendingCount })
        } else if (role === 'finance_prep') {
          // 준비위 재정(총괄): 준비위 검토 대상 + 승인건 중 미정산
          sections.push({ label: '준비위 검토 대기', count: prepPendingCount })
          sections.push({ label: '승인 미정산', count: totalApprovedUnsettledCount })
        } else if (role === 'approver_ops') {
          sections.push({ label: '운영위 승인 대기', count: opsReviewedCount })
        } else if (role === 'approver_prep') {
          sections.push({ label: '준비위 승인 대기', count: prepReviewedCount })
        } else if (role === 'session_director') {
          // 운영 위원장: 운영위 승인 대기
          sections.push({ label: '운영위 승인 대기', count: opsReviewedCount })
        } else if (role === 'logistic_admin') {
          // 준비 위원장: 준비위 승인 대기
          sections.push({ label: '준비위 승인 대기', count: prepReviewedCount })
        } else if (role === 'executive' || role === 'admin') {
          // 대회장 / super_admin: 전체 승인 대기 + 미정산
          sections.push({ label: '승인 대기', count: totalReviewedCount })
          sections.push({ label: '승인 미정산', count: totalApprovedUnsettledCount })
        }

        const totalCount = sections.reduce((sum, s) => sum + s.count, 0)
        if (totalCount === 0) continue

        const { subject, html } = buildWeeklyDigestEmail(name, projectName, sections)

        try {
          await transporter.sendMail({
            from: `지불/환불 시스템 <${gmailUser.value()}>`,
            to: email,
            subject,
            html
          })
          console.log(`Weekly digest sent to ${email} [${projectId}]: ${totalCount} items`)
        } catch (error) {
          console.error(`Failed to send weekly digest to ${email} [${projectId}]:`, error)
        }
      }
    }
  }
)

// --- Dashboard Stats ---
export const getDashboardStats = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Must be logged in')
  }

  const { projectId } = request.data as { projectId: string }
  if (!projectId || typeof projectId !== 'string') {
    throw new HttpsError('invalid-argument', 'projectId is required')
  }

  const db = admin.firestore()
  const callerUid = request.auth.uid
  const [callerSnap, projSnap] = await Promise.all([
    db.doc(`users/${callerUid}`).get(),
    db.doc(`projects/${projectId}`).get()
  ])
  const callerSystemRole = getSystemRole(callerSnap.data())
  const isSuperAdmin = callerSystemRole === 'super_admin'
  const isMember = projSnap.data()?.memberRoles?.[callerUid] != null
  if (!isSuperAdmin && !isMember) {
    throw new HttpsError('permission-denied', 'Not a member of this conference')
  }

  const projectData = projSnap.data() ?? {}
  return computeProjectStats(db, projectId, projectData)
})

export { onProjectMembersWrite } from './onProjectMembersWrite'

// --- AI Chatbot ---
import { handleChat } from './ai/chatHandler'

export const aiChat = onCall(
  {
    timeoutSeconds: 120,
    memory: '512MiB',
    secrets: [openaiApiKey, anthropicApiKey]
  },
  (request) =>
    handleChat(request, {
      openaiApiKey: openaiApiKey.value(),
      anthropicApiKey: anthropicApiKey.value()
    })
)
