import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  collection,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  query,
  where,
  serverTimestamp,
  deleteField
} from 'firebase/firestore'
import { db } from '@conference/firebase'
import { queryKeys } from './queryKeys'
import type { AppUser, Project, ProjectRole, ProjectVisibility } from '../../types'
import type { DashboardStats } from './useCloudFunctions'
import { effectiveSystemRole } from '../useProjectRole'

async function fetchProjects(appUser: AppUser): Promise<Project[]> {
  const sys = effectiveSystemRole(appUser)
  // Pending signups may only list public projects (see usePublicProjects); rules
  // deny any other project query, so do not issue one.
  if (sys === 'member' && (appUser.assignedProjectCount ?? 0) === 0) return []
  const q = query(collection(db, 'projects'), where('isActive', '==', true))
  const snap = await getDocs(q)
  const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Project)

  // super_admin: system operator sees every active project for oversight.
  if (sys === 'super_admin') return all

  // Everyone else (including systemRole=admin) only sees projects they belong to.
  // Firestore can't query map keys dynamically across the collection, so filter client-side.
  return all.filter((p) => p.memberRoles && appUser.uid in p.memberRoles)
}

export function useProjects(appUser: AppUser | null) {
  return useQuery({
    // assignedProjectCount and systemRole are in the key so the list refetches
    // the moment an admin assigns or promotes this user (the user doc is
    // live-subscribed in AuthContext). Without them a pending signup kept the
    // cached empty list until a manual reload.
    queryKey: appUser
      ? [
          ...queryKeys.projects.all(appUser.uid),
          appUser.assignedProjectCount ?? 0,
          appUser.systemRole ?? null
        ]
      : ['projects', 'none'],
    queryFn: () => fetchProjects(appUser!),
    enabled: !!appUser,
    // Keep the list on screen while it refetches for the same user, so a role or
    // assignment change does not unmount the page (and its open dialogs).
    placeholderData: (previous, previousQuery) =>
      appUser && previousQuery?.queryKey[1] === appUser.uid ? previous : undefined
  })
}

export function useCreateProject() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (params: { project: Omit<Project, 'id'>; projectId: string }) => {
      await setDoc(doc(db, 'projects', params.projectId), params.project)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() })
    }
  })
}

export function useUpdateProject() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (params: { projectId: string; data: Partial<Project> }) => {
      await setDoc(doc(db, 'projects', params.projectId), params.data, { merge: true })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() })
    }
  })
}

export function useDeletedProjects(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.projects.deleted(),
    queryFn: async () => {
      const q = query(collection(db, 'projects'), where('isActive', '==', false))
      const snap = await getDocs(q)
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Project).filter((p) => p.deletedAt)
    },
    enabled: options?.enabled
  })
}

export function useSoftDeleteProject() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (projectId: string) => {
      await setDoc(
        doc(db, 'projects', projectId),
        { isActive: false, deletedAt: serverTimestamp() },
        { merge: true }
      )
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() })
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all() })
    }
  })
}

export function useRestoreProject() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (projectId: string) => {
      await setDoc(
        doc(db, 'projects', projectId),
        { isActive: true, deletedAt: deleteField() },
        { merge: true }
      )
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() })
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all() })
    }
  })
}

/** Add one account to a project with an explicit role. */
export function useAddProjectMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (p: { projectId: string; uid: string; role: ProjectRole }) => {
      await updateDoc(doc(db, 'projects', p.projectId), { [`memberRoles.${p.uid}`]: p.role })
    },
    onSuccess: (_d, p) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() })
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.members(p.projectId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.joinRequests(p.projectId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all() })
    }
  })
}

/** Show or hide a project on the signup picker. Writes ONLY `visibility` (rules require it). */
export function useSetProjectVisibility() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (p: { projectId: string; visibility: ProjectVisibility }) => {
      await updateDoc(doc(db, 'projects', p.projectId), { visibility: p.visibility })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() })
    }
  })
}

export function useCloseProject() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (params: {
      projectId: string
      closedBy: { uid: string; name: string; email: string }
    }) => {
      await setDoc(
        doc(db, 'projects', params.projectId),
        { closedAt: serverTimestamp(), closedBy: params.closedBy },
        { merge: true }
      )
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() })
    }
  })
}

export function useReopenProject() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (projectId: string) => {
      await setDoc(
        doc(db, 'projects', projectId),
        { closedAt: deleteField(), closedBy: deleteField() },
        { merge: true }
      )
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() })
    }
  })
}

/** 영구 삭제된 대회의 버짓 리포트 스냅샷 (cleanupDeletedProjects가 생성). */
export interface ArchivedSummaryItem {
  date: string
  committee: string
  budgetCode: number
  budgetDescKey: string | null
  description: string
  amount: number
  currency: string
  status: string
}

export interface ProjectSummary {
  projectId: string
  name: string
  description: string
  documentNo: string
  budgetConfig: Project['budgetConfig'] | null
  opsBudget: Project['opsBudget'] | null
  stats: DashboardStats
  /** 코드별 상세 목록용 항목 스냅샷 (제출자/영수증 등은 포함하지 않음). 구버전 리포트에는 없을 수 있다. */
  items?: ArchivedSummaryItem[]
  itemsTruncated?: boolean
  projectDeletedAt?: { toDate?: () => Date; seconds?: number } | null
  archivedAt?: { toDate?: () => Date; seconds?: number } | null
}

export function useProjectSummaries(appUser: AppUser | null, options?: { enabled?: boolean }) {
  const isSuper = !!appUser && effectiveSystemRole(appUser) === 'super_admin'
  return useQuery({
    queryKey: [...queryKeys.projectSummaries.all(), appUser?.uid ?? 'none'],
    queryFn: async () => {
      // Rules only allow super_admin to list everything; others must filter by
      // memberAdminUids so the query is provably within the allowed scope.
      const col = collection(db, 'projectSummaries')
      const snap = await getDocs(
        isSuper ? col : query(col, where('memberAdminUids', 'array-contains', appUser!.uid))
      )
      return snap.docs.map((d) => ({ ...d.data(), projectId: d.id }) as ProjectSummary)
    },
    enabled: !!appUser && options?.enabled !== false
  })
}
