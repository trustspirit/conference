import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  collection,
  getDocs,
  doc,
  updateDoc,
  query,
  where,
  serverTimestamp
} from 'firebase/firestore'
import { db } from '@conference/firebase'
import { queryKeys } from './queryKeys'
import { isRequestable } from '../../lib/signupProjects'
import { isAwaitingAssignment } from '../../components/settings/userHelpers'
import type { AppUser, Project } from '../../types'

/** Public, active projects a pending signup can see (rules require both constraints). */
export function usePublicProjects(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.projects.public(),
    queryFn: async () => {
      const snap = await getDocs(
        query(
          collection(db, 'projects'),
          where('isActive', '==', true),
          where('visibility', '==', 'public')
        )
      )
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Project).filter(isRequestable)
    },
    enabled
  })
}

export function useRequestProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (p: { uid: string; projectId: string }) => {
      await updateDoc(doc(db, 'users', p.uid), {
        requestedProjectId: p.projectId,
        requestedAt: serverTimestamp()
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
          collection(db, 'users'),
          where('requestedProjectId', '==', projectId),
          where('assignedProjectCount', '==', 0)
        )
      )
      // Promoted system admins keep a stale requestedProjectId; they are no longer waiting.
      return snap.docs.map((d) => d.data() as AppUser).filter(isAwaitingAssignment)
    },
    staleTime: 60_000,
    enabled: !!projectId
  })
}
