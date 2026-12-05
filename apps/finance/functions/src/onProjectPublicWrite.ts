import { onDocumentWritten } from 'firebase-functions/v2/firestore'
import { getFirestore } from 'firebase-admin/firestore'
import { syncPublicProject } from './lib/publicProject'

// Re-syncs from the current project on every write (events may arrive out of
// order), so a missing or stale projection heals itself.
export const onProjectPublicWrite = onDocumentWritten('projects/{projectId}', (event) =>
  syncPublicProject(getFirestore(), event.params.projectId)
)
