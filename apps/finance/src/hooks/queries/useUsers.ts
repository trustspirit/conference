import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  collection,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  deleteField,
  getCountFromServer,
  query,
  where
} from 'firebase/firestore'
import { db } from '@conference/firebase'
import { queryKeys } from './queryKeys'
import type { AppUser, ProjectRole, SystemRole } from '../../types'
import type { ProjectMember } from './useProjectMembers'

export function useUsers() {
  return useQuery({
    queryKey: queryKeys.users.all(),
    queryFn: async () => {
      const snap = await getDocs(collection(db, 'users'))
      return snap.docs.map((d) => d.data() as AppUser)
    }
  })
}

/** Signups that belong to no project yet, counted server-side so the list is never downloaded. */
export function usePendingSignupCount(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.users.pendingSignupCount(),
    queryFn: async () => {
      const snap = await getCountFromServer(
        query(
          collection(db, 'users'),
          where('assignedProjectCount', '==', 0),
          where('systemRole', '==', 'member')
        )
      )
      return snap.data().count
    },
    enabled,
    staleTime: 60_000
  })
}

export function useUser(uid: string | undefined) {
  return useQuery({
    queryKey: queryKeys.users.detail(uid!),
    queryFn: async () => {
      const snap = await getDoc(doc(db, 'users', uid!))
      if (!snap.exists()) return null
      return snap.data() as AppUser
    },
    enabled: !!uid
  })
}

export function useDeleteUser() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (uid: string) => {
      const { httpsCallable } = await import('firebase/functions')
      const { functions } = await import('@conference/firebase')
      const deleteUserAccount = httpsCallable(functions, 'deleteUserAccount')
      await deleteUserAccount({ uid })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all() })
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() })
    }
  })
}

export function useUpdateProjectMemberRole() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      projectId,
      uid,
      role
    }: {
      projectId: string
      uid: string
      role: ProjectRole
    }) => {
      await updateDoc(doc(db, 'projects', projectId), {
        [`memberRoles.${uid}`]: role
      })
    },
    onMutate: async ({ projectId, uid, role }) => {
      const membersKey = queryKeys.projects.members(projectId)
      await queryClient.cancelQueries({ queryKey: membersKey })
      const previousMembers = queryClient.getQueryData<ProjectMember[]>(membersKey)
      if (previousMembers) {
        queryClient.setQueryData<ProjectMember[]>(
          membersKey,
          previousMembers.map((m) => (m.uid === uid ? { ...m, projectRole: role } : m))
        )
      }
      return { previousMembers }
    },
    onError: (_err, vars, ctx) => {
      if (ctx?.previousMembers) {
        queryClient.setQueryData(queryKeys.projects.members(vars.projectId), ctx.previousMembers)
      }
    },
    onSettled: (_d, _err, vars) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.members(vars.projectId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.detail(vars.projectId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() })
    }
  })
}

export function useRemoveProjectMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ projectId, uid }: { projectId: string; uid: string }) => {
      await updateDoc(doc(db, 'projects', projectId), {
        [`memberRoles.${uid}`]: deleteField()
      })
    },
    onMutate: async ({ projectId, uid }) => {
      const membersKey = queryKeys.projects.members(projectId)
      await queryClient.cancelQueries({ queryKey: membersKey })
      const previousMembers = queryClient.getQueryData<ProjectMember[]>(membersKey)
      if (previousMembers) {
        queryClient.setQueryData<ProjectMember[]>(
          membersKey,
          previousMembers.filter((m) => m.uid !== uid)
        )
      }
      return { previousMembers }
    },
    onError: (_err, vars, ctx) => {
      if (ctx?.previousMembers) {
        queryClient.setQueryData(queryKeys.projects.members(vars.projectId), ctx.previousMembers)
      }
    },
    onSettled: (_d, _err, vars) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.members(vars.projectId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.detail(vars.projectId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() })
    }
  })
}

export function useUpdateSystemRole() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ uid, systemRole }: { uid: string; systemRole: SystemRole }) => {
      await updateDoc(doc(db, 'users', uid), { systemRole })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all() })
    }
  })
}
