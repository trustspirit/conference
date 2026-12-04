import type { DocumentData, Firestore } from 'firebase-admin/firestore'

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

export async function syncPublicProject(
  db: Firestore,
  projectId: string,
  data: DocumentData | undefined
): Promise<void> {
  const ref = db.doc(`publicProjects/${projectId}`)
  const projection = publicProjectOf(data)
  await (projection ? ref.set(projection) : ref.delete())
}
