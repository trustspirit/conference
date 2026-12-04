import { useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  collection,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  deleteField,
  getCountFromServer,
  onSnapshot,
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

/**
 * Signups that belong to no project yet, kept live. A one-off count goes stale
 * right after an approval: the member write lands first and the trigger that
 * bumps `assignedProjectCount` follows a moment later, so a refetch on success
 * still sees the old number. Listening picks up the trigger's write itself.
 */
export function usePendingSignupCount(enabled: boolean) {
  const queryClient = useQueryClient()
  const queryKey = queryKeys.users.pendingSignupCount()

  useEffect(() => {
    if (!enabled) return
    const q = query(
      collection(db, 'users'),
      where('assignedProjectCount', '==', 0),
      where('systemRole', '==', 'member')
    )
    return onSnapshot(
      q,
      (snap) => queryClient.setQueryData(queryKey, snap.size),
      (err) => console.error('Pending signup subscription error:', err)
    )
    // queryKey is a fresh array each render; its contents are constant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, queryClient])

  return useQuery({
    queryKey,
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
    // The listener above keeps the cache current.
    staleTime: Infinity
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
