import { onDocumentWritten } from 'firebase-functions/v2/firestore'
import { getFirestore } from 'firebase-admin/firestore'
import { syncPublicProject } from './lib/publicProject'

// Re-synced on every write (not only when the projection changes) so any project
// write also heals a missing or stale projection.
export const onProjectPublicWrite = onDocumentWritten('projects/{projectId}', (event) =>
  syncPublicProject(getFirestore(), event.params.projectId, event.data?.after.data())
)
