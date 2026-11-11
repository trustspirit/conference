import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  type QueryConstraint,
  type QuerySnapshot
} from 'firebase/firestore'
import { db } from '@conference/firebase'
import type { Application, ApplicationStatus } from '../../types'
import { APPLY_APPLICATIONS_COLLECTION } from '../../collections'
import { queryKeys } from './queryKeys'
import { useAuth } from '../../contexts/AuthContext'
import { useConference } from '../../contexts/ConferenceContext'
import { toDate } from './firestoreUtils'

function mapApplication(id: string, data: Record<string, unknown>): Application {
  return {
    ...data,
    id,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt)
  } as Application
}

/**
 * New applications get a deterministic id so a user can hold only one per
 * conference, however many tabs or devices submit at once.
 */
function applicationDocId(conferenceId: string, uid: string): string {
  return `${conferenceId}_${uid}`
}

/** Applications created before deterministic ids have random ids; fall back to those. */
function pickOwnApplication(
  snap: QuerySnapshot,
  conferenceId: string,
  uid: string
): Application | null {
  if (snap.empty) return null
  const own = snap.docs.find((d) => d.id === applicationDocId(conferenceId, uid)) ?? snap.docs[0]
  return mapApplication(own.id, own.data())
}

type NewApplication = Omit<
  Application,
  'id' | 'createdAt' | 'updatedAt' | 'userId' | 'status' | 'memos' | 'conferenceId'
> & { status?: ApplicationStatus }

async function createApplicationDoc(
  uid: string,
  conferenceId: string,
  data: NewApplication
): Promise<string> {
  if (!conferenceId) throw new Error('A conference must be selected to apply')
  const { status, ...rest } = data
  const id = applicationDocId(conferenceId, uid)
  await setDoc(doc(db, APPLY_APPLICATIONS_COLLECTION, id), {
    ...rest,
    userId: uid,
    conferenceId,
    status: status || ('awaiting' as ApplicationStatus),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  })
  return id
}

export function useApplications() {
  const { appUser } = useAuth()
  const { currentConference } = useConference()
  const conferenceId = currentConference?.id

  return useQuery({
    queryKey: [
      ...(appUser?.role === 'bishop'
        ? [...queryKeys.applications.byWard(appUser.ward), appUser.stake]
        : appUser?.role === 'stake_president'
          ? queryKeys.applications.byStake(appUser.stake)
          : queryKeys.applications.all()),
      conferenceId
    ],
    queryFn: async () => {
      const constraints: QueryConstraint[] = [orderBy('createdAt', 'desc')]
      if (conferenceId) constraints.unshift(where('conferenceId', '==', conferenceId))
      // Security rules scope leaders to their own unit, and a list query is
      // only allowed when its filters prove it stays inside that scope.
      if (appUser?.role === 'bishop') {
        constraints.unshift(where('stake', '==', appUser.stake), where('ward', '==', appUser.ward))
      } else if (appUser?.role === 'stake_president') {
        constraints.unshift(where('stake', '==', appUser.stake))
      }
      const q = query(collection(db, APPLY_APPLICATIONS_COLLECTION), ...constraints)
      const snap = await getDocs(q)
      return snap.docs.map((d) => mapApplication(d.id, d.data()))
    },
    enabled: !!appUser && appUser.role !== 'applicant' && !!conferenceId
  })
}

export function useMyApplication() {
  const { appUser } = useAuth()
  const { currentConference } = useConference()
  const conferenceId = currentConference?.id

  return useQuery({
    queryKey: [...queryKeys.applications.byUser(appUser?.uid || ''), conferenceId],
    queryFn: async () => {
      const constraints: QueryConstraint[] = [where('userId', '==', appUser!.uid)]
      if (conferenceId) constraints.push(where('conferenceId', '==', conferenceId))
      const q = query(collection(db, APPLY_APPLICATIONS_COLLECTION), ...constraints)
      const snap = await getDocs(q)
      return pickOwnApplication(snap, conferenceId ?? '', appUser!.uid)
    },
    enabled: !!appUser && !!conferenceId
  })
}

/** Query my application for a specific conference (no ConferenceContext dependency) */
export function useMyApplicationByConference(conferenceId: string) {
  const { appUser } = useAuth()

  return useQuery({
    queryKey: [...queryKeys.applications.byUser(appUser?.uid || ''), conferenceId],
    queryFn: async () => {
      const q = query(
        collection(db, APPLY_APPLICATIONS_COLLECTION),
        where('userId', '==', appUser!.uid),
        where('conferenceId', '==', conferenceId)
      )
      const snap = await getDocs(q)
      return pickOwnApplication(snap, conferenceId, appUser!.uid)
    },
    enabled: !!appUser && !!conferenceId
  })
}

/** Create application with explicit conferenceId (no ConferenceContext dependency) */
export function useCreateApplicationForConference() {
  const queryClient = useQueryClient()
  const { appUser } = useAuth()

  return useMutation({
    mutationFn: async ({ conferenceId, ...data }: NewApplication & { conferenceId: string }) =>
      createApplicationDoc(appUser!.uid, conferenceId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] })
    }
  })
}

export function useApplicationDetail(id: string) {
  return useQuery({
    queryKey: queryKeys.applications.detail(id),
    queryFn: async () => {
      const snap = await getDoc(doc(db, APPLY_APPLICATIONS_COLLECTION, id))
      if (!snap.exists()) return null
      return mapApplication(snap.id, snap.data())
    },
    enabled: !!id
  })
}

export function useCreateApplication() {
  const queryClient = useQueryClient()
  const { appUser } = useAuth()
  const { currentConference } = useConference()

  return useMutation({
    mutationFn: async (data: NewApplication) =>
      createApplicationDoc(appUser!.uid, currentConference?.id || '', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] })
    }
  })
}

export function useUpdateApplication() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, ...data }: Partial<Application> & { id: string }) => {
      await updateDoc(doc(db, APPLY_APPLICATIONS_COLLECTION, id), {
        ...data,
        updatedAt: serverTimestamp()
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] })
    }
  })
}

export function useUpdateApplicationStatus() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ApplicationStatus }) => {
      await updateDoc(doc(db, APPLY_APPLICATIONS_COLLECTION, id), {
        status,
        updatedAt: serverTimestamp()
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] })
    }
  })
}

export function useDeleteApplication() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      await deleteDoc(doc(db, APPLY_APPLICATIONS_COLLECTION, id))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] })
    }
  })
}
