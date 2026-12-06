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
  deleteField,
  FieldPath
} from 'firebase/firestore'
import { db } from '@conference/firebase'
import { queryKeys } from './queryKeys'
import type { AppUser, Project, ProjectRole, ProjectVisibility } from '../../types'
import type { DashboardStats } from './useCloudFunctions'
import { effectiveSystemRole } from '../useProjectRole'
import { COLLECTIONS } from '../../../functions/src/shared/collections'

async function fetchProjects(appUser: AppUser): Promise<Project[]> {
  const sys = effectiveSystemRole(appUser)
  // Pending signups read publicProjects (see usePublicProjects) instead.
  if (sys === 'member' && (appUser.assignedProjectCount ?? 0) === 0) return []
  const col = collection(db, COLLECTIONS.projects)
  const memberOnly = sys !== 'super_admin' && sys !== 'admin'
  // Rules let members read only their own conferences, so their list must filter on
  // memberRoles.<uid>. A second filter would need a per-uid composite index, so
  // isActive is checked here.
  const snap = await getDocs(
    memberOnly
      ? query(col, where(new FieldPath('memberRoles', appUser.uid), '!=', null))
      : query(col, where('isActive', '==', true))
  )
  const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Project)
  if (sys === 'super_admin') return all
  return all.filter((p) => p.isActive && p.memberRoles?.[appUser.uid] != null)
}

export function useProjects(appUser: AppUser | null) {
  return useQuery({
    // Keyed on assignment/role so the list refetches when an admin assigns or promotes this user.
    queryKey: appUser
      ? [
          ...queryKeys.projects.all(appUser.uid),
          appUser.assignedProjectCount ?? 0,
          appUser.systemRole ?? null
        ]
      : ['projects', 'none'],
    queryFn: () => fetchProjects(appUser!),
    enabled: !!appUser,
    // Keeps the page (and open dialogs) mounted while the same user's list refetches.
    placeholderData: (previous, previousQuery) =>
      appUser && previousQuery?.queryKey[1] === appUser.uid ? previous : undefined
  })
}

export function useCreateProject() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (params: { project: Omit<Project, 'id'>; projectId: string }) => {
      await setDoc(doc(db, COLLECTIONS.projects, params.projectId), params.project)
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
      await setDoc(doc(db, COLLECTIONS.projects, params.projectId), params.data, { merge: true })
    },
    onSuccess: (_, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() })
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.stats(projectId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.budget.usage(projectId) })
    }
  })
}

export function useDeletedProjects(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.projects.deleted(),
    queryFn: async () => {
      const q = query(collection(db, COLLECTIONS.projects), where('isActive', '==', false))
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
        doc(db, COLLECTIONS.projects, projectId),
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
        doc(db, COLLECTIONS.projects, projectId),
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
      await updateDoc(doc(db, COLLECTIONS.projects, p.projectId), {
        [`memberRoles.${p.uid}`]: p.role
      })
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
      await updateDoc(doc(db, COLLECTIONS.projects, p.projectId), { visibility: p.visibility })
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
        doc(db, COLLECTIONS.projects, params.projectId),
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
        doc(db, COLLECTIONS.projects, projectId),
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
      const col = collection(db, COLLECTIONS.projectSummaries)
      const snap = await getDocs(
        isSuper ? col : query(col, where('memberAdminUids', 'array-contains', appUser!.uid))
      )
      return snap.docs.map((d) => ({ ...d.data(), projectId: d.id }) as ProjectSummary)
    },
    enabled: !!appUser && options?.enabled !== false
  })
}
