import { onDocumentWritten } from 'firebase-functions/v2/firestore'
import { getFirestore } from 'firebase-admin/firestore'
import { changedMemberUids, syncAssignedProjectCounts } from './lib/assignedProjectCount'
import { COLLECTIONS } from './shared/collections'

// The count is recomputed from the projects collection instead of incremented:
// triggers are delivered at least once, and a replayed increment would leave
// assignedProjectCount wrong — it gates both the assignment screen and the
// "active caller" check in the security rules.
export const onProjectMembersWrite = onDocumentWritten(
  { document: `${COLLECTIONS.projects}/{projectId}`, retry: true },
  async (event) => {
    const before = (event.data?.before.data()?.memberRoles ?? {}) as Record<string, unknown>
    const after = (event.data?.after.data()?.memberRoles ?? {}) as Record<string, unknown>
    const affected = changedMemberUids(before, after)
    if (affected.length === 0) return
    await syncAssignedProjectCounts(getFirestore(), affected)
  }
)
