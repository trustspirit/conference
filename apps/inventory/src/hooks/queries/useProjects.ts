import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  collection,
  getDoc,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  Timestamp
} from 'firebase/firestore'
import { db } from '@conference/firebase'
import { INVENTORY_ITEMS_COLLECTION, INVENTORY_PROJECTS_COLLECTION } from '../../collections'
import { useAuth } from '../../contexts/AuthContext'
import { isAdmin } from '../../lib/roles'
import { Project } from '../../types'
import { queryKeys } from './queryKeys'
import { toDate } from '../../lib/firestore'

export class ProjectNotEmptyError extends Error {
  constructor() {
    super('Project still has items')
    this.name = 'ProjectNotEmptyError'
  }
}

function docToProject(d: { id: string; data(): Record<string, unknown> }): Project {
  const data = d.data()
  return {
    id: d.id,
    name: data.name,
    description: data.description || '',
    startDate: toDate(data.startDate),
    endDate: toDate(data.endDate),
    createdBy: data.createdBy,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    isActive: data.isActive ?? true
  } as Project
}

/**
 * Admins get every project; everyone else only the projects assigned to them.
 */
export function useProjects() {
  const { appUser } = useAuth()
  const admin = isAdmin(appUser?.role)
  const assignedIds = admin ? [] : [...(appUser?.projectIds ?? [])].sort()

  return useQuery({
    queryKey: admin ? queryKeys.projects.all() : queryKeys.projects.assigned(assignedIds),
    queryFn: async () => {
      if (admin) {
        const snap = await getDocs(collection(db, INVENTORY_PROJECTS_COLLECTION))
        return snap.docs.map(docToProject)
      }
      // Security rules are not filters: a membership-scoped rule rejects an unfiltered
      // collection read, so assigned projects are fetched one document at a time.
      const snaps = await Promise.all(
        assignedIds.map((id) =>
          getDoc(doc(db, INVENTORY_PROJECTS_COLLECTION, id)).catch((error) => {
            console.error('Failed to load project', id, error)
            return null
          })
        )
      )
      return snaps.flatMap((snap) =>
        snap?.exists() ? [docToProject({ id: snap.id, data: () => snap.data() })] : []
      )
    },
    enabled: !!appUser
  })
}

export function useCreateProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (project: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>) => {
      const ref = doc(collection(db, INVENTORY_PROJECTS_COLLECTION))
      const now = Timestamp.now()
      await setDoc(ref, {
        ...project,
        startDate: Timestamp.fromDate(project.startDate),
        endDate: Timestamp.fromDate(project.endDate),
        createdAt: now,
        updatedAt: now
      })
      return ref.id
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.projects.all() })
  })
}

export function useUpdateProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...fields }: Partial<Project> & { id: string }) => {
      const data: Record<string, unknown> = { ...fields, updatedAt: Timestamp.now() }
      if (fields.startDate) data.startDate = Timestamp.fromDate(fields.startDate)
      if (fields.endDate) data.endDate = Timestamp.fromDate(fields.endDate)
      await updateDoc(doc(db, INVENTORY_PROJECTS_COLLECTION, id), data)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.projects.all() })
  })
}

export function useDeleteProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      // Items only reference projects by id, so deleting a project that still has items
      // would leave them unreachable from every project view.
      const remaining = await getDocs(
        query(
          collection(db, INVENTORY_ITEMS_COLLECTION),
          where('projectIds', 'array-contains', id),
          limit(1)
        )
      )
      if (!remaining.empty) throw new ProjectNotEmptyError()
      await deleteDoc(doc(db, INVENTORY_PROJECTS_COLLECTION, id))
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.projects.all() })
  })
}
