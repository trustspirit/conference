import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  collection,
  getDocs,
  doc,
  updateDoc,
  query,
  where,
  deleteField,
  serverTimestamp
} from 'firebase/firestore'
import { db } from '@conference/firebase'
import { queryKeys } from './queryKeys'
import { isAwaitingAssignment } from '../../components/settings/userHelpers'
import type { AppUser, PublicProject } from '../../types'
import { COLLECTIONS } from '../../../functions/src/shared/collections'

/** Projects a pending signup can request (the trigger-maintained projection). */
export function usePublicProjects(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.projects.public(),
    queryFn: async () => {
      const snap = await getDocs(collection(db, COLLECTIONS.publicProjects))
      return snap.docs.map((d) => ({ id: d.id, name: d.data().name }) as PublicProject)
    },
    enabled
  })
}

export function useRequestProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (p: { uid: string; projectId: string }) => {
      await updateDoc(doc(db, COLLECTIONS.users, p.uid), {
        requestedProjectId: p.projectId,
        requestedAt: serverTimestamp(),
        joinRequestDeclined: deleteField()
      })
    },
    onSuccess: (_d, p) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all() })
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.joinRequests(p.projectId) })
    }
  })
}

export function useDeclineJoinRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (p: { uid: string; projectId: string }) => {
      await updateDoc(doc(db, COLLECTIONS.users, p.uid), {
        requestedProjectId: null,
        requestedAt: deleteField(),
        joinRequestDeclined: true
      })
    },
    onSuccess: (_d, p) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all() })
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.joinRequests(p.projectId) })
    }
  })
}

/** Pending accounts that asked to join this project. */
export function useJoinRequests(projectId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.projects.joinRequests(projectId ?? ''),
    queryFn: async () => {
      const snap = await getDocs(
        query(
          collection(db, COLLECTIONS.users),
          where('requestedProjectId', '==', projectId),
          where('assignedProjectCount', '==', 0)
        )
      )
      // Promoted system admins keep a stale requestedProjectId; they are no longer waiting.
      return snap.docs.map((d) => d.data() as AppUser).filter(isAwaitingAssignment)
    },
    staleTime: 60_000,
    refetchInterval: 60_000,
    enabled: !!projectId
  })
}
