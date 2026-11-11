import * as admin from 'firebase-admin'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import * as logger from 'firebase-functions/logger'

admin.initializeApp()
const firestore = admin.firestore()

const USERS = 'apply_users'
const APPLICATIONS = 'apply_applications'
const MEMOS = 'apply_memos'
const RECOMMENDATIONS = 'apply_recommendations'
const RECOMMENDATION_COMMENTS = 'apply_recommendation_comments'
const STAKE_WARD_CHANGE_REQUESTS = 'apply_stakeWardChangeRequests'
const CONFERENCES = 'apply_conferences'
const POSITIONS = 'apply_positions'

// Firestore allows at most 500 writes per batch.
const BATCH_SIZE = 400

async function deleteInBatches(refs: admin.firestore.DocumentReference[]): Promise<void> {
  for (let i = 0; i < refs.length; i += BATCH_SIZE) {
    const batch = firestore.batch()
    refs.slice(i, i + BATCH_SIZE).forEach((ref) => batch.delete(ref))
    await batch.commit()
  }
}

async function updateInBatches(
  refs: admin.firestore.DocumentReference[],
  data: admin.firestore.UpdateData<admin.firestore.DocumentData>
): Promise<void> {
  for (let i = 0; i < refs.length; i += BATCH_SIZE) {
    const batch = firestore.batch()
    refs.slice(i, i + BATCH_SIZE).forEach((ref) => batch.update(ref, data))
    await batch.commit()
  }
}

/**
 * Delete a user and cascade-delete all related documents.
 * Only admins can call this function.
 */
export const deleteUser = onCall({ invoker: 'public' }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Must be authenticated')
  }

  // Verify caller is admin
  const callerDoc = await firestore.doc(`${USERS}/${request.auth.uid}`).get()
  if (!callerDoc.exists || callerDoc.data()?.role !== 'admin') {
    throw new HttpsError('permission-denied', 'Only admins can delete users')
  }

  const { uid } = request.data
  if (!uid || typeof uid !== 'string') {
    throw new HttpsError('invalid-argument', 'uid is required')
  }

  const refs: admin.firestore.DocumentReference[] = []

  // Delete user's applications
  const applications = await firestore.collection(APPLICATIONS).where('userId', '==', uid).get()
  applications.docs.forEach((doc) => refs.push(doc.ref))

  // Delete memos authored by user
  const memos = await firestore.collection(MEMOS).where('authorId', '==', uid).get()
  memos.docs.forEach((doc) => refs.push(doc.ref))

  // Delete recommendations by leader
  const recommendations = await firestore
    .collection(RECOMMENDATIONS)
    .where('leaderId', '==', uid)
    .get()
  recommendations.docs.forEach((doc) => refs.push(doc.ref))

  // Delete comments authored by user
  const comments = await firestore
    .collection(RECOMMENDATION_COMMENTS)
    .where('authorId', '==', uid)
    .get()
  comments.docs.forEach((doc) => refs.push(doc.ref))

  // Delete stake/ward change requests by user
  const changeRequests = await firestore
    .collection(STAKE_WARD_CHANGE_REQUESTS)
    .where('userId', '==', uid)
    .get()
  changeRequests.docs.forEach((doc) => refs.push(doc.ref))

  // User document last, so a failed run can simply be retried
  refs.push(firestore.doc(`${USERS}/${uid}`))

  await deleteInBatches(refs)

  // Delete Firebase Auth user
  try {
    await admin.auth().deleteUser(uid)
  } catch (error) {
    // User may not exist in Auth (already deleted)
    console.warn('Could not delete auth user:', error)
  }

  return { success: true }
})

/**
 * Approve or reject a stake/ward change request.
 * Cascades updates to user, applications, and recommendations.
 */
export const approveStakeWardChange = onCall({ invoker: 'public' }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Must be authenticated')
  }

  const { requestId, approved } = request.data
  if (
    typeof requestId !== 'string' ||
    !requestId ||
    requestId.includes('/') ||
    typeof approved !== 'boolean'
  ) {
    throw new HttpsError('invalid-argument', 'requestId and approved are required')
  }

  // Verify caller has permission
  const callerUid = request.auth.uid
  const callerDoc = await firestore.doc(`${USERS}/${callerUid}`).get()
  const callerData = callerDoc.data()
  const callerRole = callerData?.role
  if (!['admin', 'stake_president', 'bishop'].includes(callerRole)) {
    throw new HttpsError('permission-denied', 'Insufficient permissions')
  }
  // Leaders pick their own role at sign-up; it only counts once an admin approved it.
  if (callerRole !== 'admin' && callerData?.leaderStatus !== 'approved') {
    throw new HttpsError('permission-denied', 'Leader account is not approved yet')
  }

  const requestRef = firestore.doc(`${STAKE_WARD_CHANGE_REQUESTS}/${requestId}`)
  const decision = {
    status: approved ? 'approved' : 'rejected',
    approvedAt: admin.firestore.FieldValue.serverTimestamp(),
    approvedBy: callerUid,
    approvedByName: callerData?.name || ''
  }

  // The pending check and the status change share a transaction so two
  // approvers cannot both process the same request.
  const requestData = await firestore.runTransaction(async (tx) => {
    const requestDoc = await tx.get(requestRef)
    if (!requestDoc.exists) {
      throw new HttpsError('not-found', 'Request not found')
    }

    const data = requestDoc.data()!
    if (data.status !== 'pending') {
      throw new HttpsError('failed-precondition', 'Request already processed')
    }

    // Non-admin callers must match the requested stake/ward
    if (callerRole !== 'admin') {
      const callerStake = callerData?.stake || ''
      const callerWard = callerData?.ward || ''
      if (callerRole === 'stake_president' && callerStake !== data.requestedStake) {
        throw new HttpsError('permission-denied', 'Can only approve requests for your stake')
      }
      if (
        callerRole === 'bishop' &&
        (callerStake !== data.requestedStake || callerWard !== data.requestedWard)
      ) {
        throw new HttpsError('permission-denied', 'Can only approve requests for your ward')
      }
    }

    if (approved) {
      const userRef = firestore.doc(`${USERS}/${data.userId}`)
      const userDoc = await tx.get(userRef)
      if (!userDoc.exists) {
        throw new HttpsError('failed-precondition', 'Requesting user no longer exists')
      }
      tx.update(userRef, {
        stake: data.requestedStake,
        ward: data.requestedWard,
        pendingStake: admin.firestore.FieldValue.delete(),
        pendingWard: admin.firestore.FieldValue.delete()
      })
    }

    tx.update(requestRef, decision)
    return data
  })

  if (!approved) {
    return { success: true }
  }

  // Cascade to the user's applications and recommendations. Done outside the
  // transaction (a leader can own more documents than one transaction may
  // write); the update is idempotent.
  const [apps, recs] = await Promise.all([
    firestore.collection(APPLICATIONS).where('userId', '==', requestData.userId).get(),
    firestore.collection(RECOMMENDATIONS).where('leaderId', '==', requestData.userId).get()
  ])
  await updateInBatches(
    [...apps.docs, ...recs.docs].map((doc) => doc.ref),
    {
      stake: requestData.requestedStake,
      ward: requestData.requestedWard,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }
  )

  return { success: true }
})

/**
 * Cascade-delete a conference and all related data.
 */
async function cascadeDeleteConference(conferenceId: string): Promise<void> {
  // 1. Collect application IDs for this conference
  const appSnap = await firestore
    .collection(APPLICATIONS)
    .where('conferenceId', '==', conferenceId)
    .get()
  const applicationIds = appSnap.docs.map((d) => d.id)

  // 2. Collect recommendation IDs for this conference
  const recSnap = await firestore
    .collection(RECOMMENDATIONS)
    .where('conferenceId', '==', conferenceId)
    .get()
  const recommendationIds = recSnap.docs.map((d) => d.id)

  // Collect all refs to delete
  const allRefs: admin.firestore.DocumentReference[] = []

  // Application memos (query in chunks of 30 for 'in' operator limit)
  for (let i = 0; i < applicationIds.length; i += 30) {
    const chunk = applicationIds.slice(i, i + 30)
    const memoSnap = await firestore.collection(MEMOS).where('applicationId', 'in', chunk).get()
    memoSnap.docs.forEach((d) => allRefs.push(d.ref))
  }

  // Recommendation comments (query in chunks of 30)
  for (let i = 0; i < recommendationIds.length; i += 30) {
    const chunk = recommendationIds.slice(i, i + 30)
    const commentSnap = await firestore
      .collection(RECOMMENDATION_COMMENTS)
      .where('recommendationId', 'in', chunk)
      .get()
    commentSnap.docs.forEach((d) => allRefs.push(d.ref))
  }

  // Applications
  appSnap.docs.forEach((d) => allRefs.push(d.ref))

  // Recommendations
  recSnap.docs.forEach((d) => allRefs.push(d.ref))

  // Positions
  const posSnap = await firestore
    .collection(POSITIONS)
    .where('conferenceId', '==', conferenceId)
    .get()
  posSnap.docs.forEach((d) => allRefs.push(d.ref))

  // Conference document itself
  allRefs.push(firestore.doc(`${CONFERENCES}/${conferenceId}`))

  await deleteInBatches(allRefs)
}

/**
 * Permanently delete a deactivated conference and all related data.
 * Only admins can call this function.
 */
export const permanentlyDeleteConference = onCall({ invoker: 'public' }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Must be authenticated')
  }

  const callerDoc = await firestore.doc(`${USERS}/${request.auth.uid}`).get()
  if (!callerDoc.exists || callerDoc.data()?.role !== 'admin') {
    throw new HttpsError('permission-denied', 'Only admins can permanently delete conferences')
  }

  const { conferenceId } = request.data
  if (!conferenceId || typeof conferenceId !== 'string') {
    throw new HttpsError('invalid-argument', 'conferenceId is required')
  }

  const confDoc = await firestore.doc(`${CONFERENCES}/${conferenceId}`).get()
  if (!confDoc.exists) {
    throw new HttpsError('not-found', 'Conference not found')
  }

  await cascadeDeleteConference(conferenceId)
  return { success: true }
})

/**
 * Scheduled function that runs daily at 00:00 UTC.
 * Permanently deletes conferences that have been deactivated for more than 30 days.
 */
export const cleanupDeactivatedConferences = onSchedule('every day 00:00', async () => {
  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

  const snap = await firestore.collection(CONFERENCES).where('isActive', '==', false).get()

  for (const doc of snap.docs) {
    const data = doc.data()
    const deactivatedAt = data.deactivatedAt?.toDate?.() ?? null
    if (deactivatedAt && deactivatedAt < thirtyDaysAgo) {
      logger.info(`Auto-deleting conference ${doc.id} (deactivated at ${deactivatedAt})`)
      await cascadeDeleteConference(doc.id)
    }
  }
})
