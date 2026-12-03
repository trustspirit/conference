import { onDocumentWritten } from 'firebase-functions/v2/firestore'
import { getFirestore } from 'firebase-admin/firestore'
import {
  assignmentPatch,
  changedMemberUids,
  countAssignedProjects
} from './lib/assignedProjectCount'

const NOT_FOUND = 5

// The count is recomputed from the projects collection instead of incremented:
// triggers are delivered at least once, and a replayed increment would leave
// assignedProjectCount wrong — it gates both the assignment screen and the
// "active caller" check in the security rules.
export const onProjectMembersWrite = onDocumentWritten('projects/{projectId}', async (event) => {
  const before = (event.data?.before.data()?.memberRoles ?? {}) as Record<string, unknown>
  const after = (event.data?.after.data()?.memberRoles ?? {}) as Record<string, unknown>
  const affected = changedMemberUids(before, after)
  if (affected.length === 0) return

  const db = getFirestore()
  const projects = await db.collection('projects').select('memberRoles').get()
  const allMemberRoles = projects.docs.map(
    (d) => d.data().memberRoles as Record<string, unknown> | undefined
  )

  await Promise.all(
    affected.map(async (uid) => {
      try {
        // update(), not set(merge): a deleted user must not be resurrected as a
        // doc holding nothing but a counter.
        await db
          .doc(`users/${uid}`)
          .update(assignmentPatch(countAssignedProjects(allMemberRoles, uid)))
      } catch (err) {
        if ((err as { code?: number }).code !== NOT_FOUND) throw err
      }
    })
  )
})
