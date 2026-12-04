import { onDocumentWritten } from 'firebase-functions/v2/firestore'
import { getFirestore } from 'firebase-admin/firestore'
import { syncPublicProject } from './lib/publicProject'

// Reads the project fresh (events may arrive out of order) and re-syncs on every
// write, so a missing or stale projection heals itself.
export const onProjectPublicWrite = onDocumentWritten('projects/{projectId}', async (event) => {
  const db = getFirestore()
  const { projectId } = event.params
  const snap = await db.doc(`projects/${projectId}`).get()
  await syncPublicProject(db, projectId, snap.data())
})
