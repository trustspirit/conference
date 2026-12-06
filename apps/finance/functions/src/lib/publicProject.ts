import type { DocumentData, Firestore } from 'firebase-admin/firestore'
import { COLLECTIONS } from '../shared/collections'

export interface PublicProject {
  name: string
}

// What a pending signup may see of a project: only its name, and only while it
// can be requested (same test as requestableProject in firestore.rules).
export function publicProjectOf(data: DocumentData | undefined): PublicProject | null {
  if (
    !data ||
    data.visibility !== 'public' ||
    data.isActive !== true ||
    data.closedAt != null ||
    data.deletedAt != null
  ) {
    return null
  }
  return { name: typeof data.name === 'string' ? data.name : '' }
}

// Reads the project and writes the projection in one transaction, so a late run
// can't overwrite a newer projection with a stale one.
export async function syncPublicProject(db: Firestore, projectId: string): Promise<void> {
  const projectRef = db.doc(`${COLLECTIONS.projects}/${projectId}`)
  const ref = db.doc(`${COLLECTIONS.publicProjects}/${projectId}`)
  await db.runTransaction(async (tx) => {
    const projection = publicProjectOf((await tx.get(projectRef)).data())
    if (projection) tx.set(ref, projection)
    else tx.delete(ref)
  })
}
