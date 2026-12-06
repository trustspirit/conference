import {
  useQuery,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
  QueryClient
} from '@tanstack/react-query'
import {
  collection,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  runTransaction,
  getCountFromServer,
  limit,
  startAfter,
  writeBatch,
  QueryDocumentSnapshot,
  DocumentData,
  QueryConstraint,
  type UpdateData
} from 'firebase/firestore'
import { db } from '@conference/firebase'
import { DELETABLE_STATUSES } from '../../lib/roles'
import { buildRejectUpdate, buildForceRejectUpdate } from '../../lib/rejectUpdate'
import { queryKeys } from './queryKeys'
import type { PaymentRequest, ReceiptDisplaySizes, RequestStatus } from '../../types'
import { COLLECTIONS } from '../../../functions/src/shared/collections'
import { isRequestStatus } from '../../../functions/src/shared/requestStatus'

const PAGE_SIZE = 20

/** byIds and resubmissionCount don't share the ['requests', projectId] prefix, so they're invalidated separately. */
export function invalidateRequestCaches(
  queryClient: QueryClient,
  projectId: string,
  requestId?: string
) {
  queryClient.invalidateQueries({ queryKey: ['requests', projectId] })
  queryClient.invalidateQueries({ queryKey: ['requests', 'byIds'] })
  queryClient.invalidateQueries({ queryKey: ['requests', 'resubmissionCount'] })
  queryClient.invalidateQueries({ queryKey: ['requests', 'ownResubmission'] })
  if (requestId) {
    queryClient.invalidateQueries({ queryKey: queryKeys.requests.detail(requestId) })
  }
  queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.stats(projectId) })
  queryClient.invalidateQueries({ queryKey: queryKeys.budget.usage(projectId) })
}

/** Recursively strip undefined values from an object (Firestore rejects undefined) */
function stripUndefined<T>(obj: T): T {
  if (Array.isArray(obj)) return obj.map(stripUndefined) as T
  if (obj !== null && typeof obj === 'object' && !(obj instanceof Date)) {
    const cleaned: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      if (value !== undefined) cleaned[key] = stripUndefined(value)
    }
    return cleaned as T
  }
  return obj
}

export async function fetchAllRequests(
  projectId: string,
  committee?: 'operations' | 'preparation',
  status?: RequestStatus | RequestStatus[]
): Promise<PaymentRequest[]> {
  const committeeConstraint = committee ? [where('committee', '==', committee)] : []
  const statusConstraint = status
    ? [where('status', Array.isArray(status) ? 'in' : '==', status)]
    : []
  const q = query(
    collection(db, COLLECTIONS.requests),
    where('projectId', '==', projectId),
    ...statusConstraint,
    ...committeeConstraint,
    orderBy('createdAt', 'desc')
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PaymentRequest)
}

/** Every request matching the filters in one read, for orders and filters Firestore cannot page by. */
export function useAllRequests(
  projectId: string | undefined,
  status: RequestStatus | RequestStatus[] | undefined,
  committee: 'operations' | 'preparation' | undefined,
  enabled: boolean
) {
  const statusKey = Array.isArray(status) ? status.join(',') : status
  return useQuery({
    queryKey: queryKeys.requests.full(projectId!, statusKey, committee),
    queryFn: () => fetchAllRequests(projectId!, committee, status),
    placeholderData: keepPreviousData,
    enabled: !!projectId && enabled
  })
}

/**
 * Requests of a project limited to the given statuses (and optionally one
 * committee). Use this instead of loading the whole collection when a view only
 * needs part of the workflow. Staff-only: the security rules let a plain member
 * list nothing but their own requests.
 */
export function useRequestsByStatus(
  projectId: string | undefined,
  statuses: readonly RequestStatus[],
  options?: { committee?: 'operations' | 'preparation'; enabled?: boolean }
) {
  const committee = options?.committee
  const statusKey = statuses.join(',')
  return useQuery({
    queryKey: queryKeys.requests.byStatus(projectId!, statusKey, committee),
    queryFn: async () => {
      const q = query(
        collection(db, COLLECTIONS.requests),
        where('projectId', '==', projectId),
        where('status', 'in', [...statuses]),
        ...(committee ? [where('committee', '==', committee)] : []),
        orderBy('createdAt', 'desc')
      )
      const snap = await getDocs(q)
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PaymentRequest)
    },
    enabled: !!projectId && options?.enabled !== false
  })
}

/** Number of resubmissions that point at a request. Super-admin only (delete dialog). */
export function useResubmissionCount(requestId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.requests.resubmissionCount(requestId!),
    queryFn: async () => {
      const q = query(
        collection(db, COLLECTIONS.requests),
        where('originalRequestId', '==', requestId)
      )
      const snap = await getCountFromServer(q)
      return snap.data().count
    },
    enabled: !!requestId && enabled
  })
}

// The requestedBy.uid filter is required for the query to pass the owner read rule.
export function useOwnResubmission(requestId: string | undefined, uid: string | undefined) {
  return useQuery({
    queryKey: queryKeys.requests.ownResubmission(requestId!, uid!),
    queryFn: async () => {
      const q = query(
        collection(db, COLLECTIONS.requests),
        where('requestedBy.uid', '==', uid),
        where('originalRequestId', '==', requestId),
        limit(1)
      )
      const snap = await getDocs(q)
      return snap.empty ? null : snap.docs[0].id
    },
    enabled: !!requestId && !!uid
  })
}

export function useMyRequests(projectId: string | undefined, uid: string | undefined) {
  return useQuery({
    queryKey: queryKeys.requests.byUser(projectId!, uid!),
    queryFn: async () => {
      const q = query(
        collection(db, COLLECTIONS.requests),
        where('projectId', '==', projectId),
        where('requestedBy.uid', '==', uid),
        orderBy('createdAt', 'desc')
      )
      const snap = await getDocs(q)
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PaymentRequest)
    },
    enabled: !!projectId && !!uid
  })
}

export function useApprovedRequests(projectId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.requests.approved(projectId!),
    queryFn: async () => {
      const q = query(
        collection(db, COLLECTIONS.requests),
        where('projectId', '==', projectId),
        where('status', '==', 'approved'),
        orderBy('createdAt', 'desc')
      )
      const snap = await getDocs(q)
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PaymentRequest)
    },
    enabled: !!projectId
  })
}

export function useInfiniteRequests(
  projectId: string | undefined,
  status?: RequestStatus | RequestStatus[],
  sort?: { field: string; dir: 'asc' | 'desc' },
  committee?: 'operations' | 'preparation',
  corporateCardOnly?: boolean,
  enabled = true
) {
  // 법인카드 필터는 정렬을 createdAt desc 로 고정한다. 정렬 축을 전부 열면
  // projectId × status × committee × isCorporateCard × 정렬 5종 조합으로
  // 복합 인덱스가 약 40개 더 필요해진다.
  const sortField = corporateCardOnly ? 'createdAt' : (sort?.field ?? 'createdAt')
  const sortDir: 'asc' | 'desc' = corporateCardOnly ? 'desc' : (sort?.dir ?? 'desc')
  const sortKey = `${sortField}-${sortDir}`

  const statusKey = Array.isArray(status) ? status.join(',') : status
  const queryKey = statusKey
    ? queryKeys.requests.infiniteByStatus(
        projectId!,
        statusKey,
        sortKey,
        committee,
        corporateCardOnly
      )
    : queryKeys.requests.infinite(projectId!, sortKey, committee, corporateCardOnly)

  return useInfiniteQuery({
    queryKey,
    queryFn: async ({ pageParam }) => {
      const statusConstraint = status
        ? Array.isArray(status)
          ? [where('status', 'in', status)]
          : [where('status', '==', status)]
        : []
      const committeeConstraint = committee ? [where('committee', '==', committee)] : []
      // isCorporateCard is only written when true, so '== false' would miss most docs.
      const corporateConstraint = corporateCardOnly ? [where('isCorporateCard', '==', true)] : []
      const constraints: QueryConstraint[] = [
        where('projectId', '==', projectId),
        ...statusConstraint,
        ...committeeConstraint,
        ...corporateConstraint,
        orderBy(sortField, sortDir)
      ]
      if (pageParam) constraints.push(startAfter(pageParam))
      constraints.push(limit(PAGE_SIZE))

      const q = query(collection(db, COLLECTIONS.requests), ...constraints)
      const snap = await getDocs(q)
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PaymentRequest)
      return { items, lastDoc: snap.docs[snap.docs.length - 1] ?? null }
    },
    initialPageParam: null as QueryDocumentSnapshot<DocumentData> | null,
    getNextPageParam: (lastPage) =>
      lastPage.items.length < PAGE_SIZE ? undefined : lastPage.lastDoc,
    placeholderData: keepPreviousData,
    enabled: !!projectId && enabled
  })
}

export function useInfiniteMyRequests(
  projectId: string | undefined,
  uid: string | undefined,
  status?: RequestStatus | RequestStatus[]
) {
  const statusKey = Array.isArray(status) ? status.join(',') : status
  return useInfiniteQuery({
    queryKey: [...queryKeys.requests.infiniteByUser(projectId!, uid!), statusKey],
    queryFn: async ({ pageParam }) => {
      const statusConstraint = status
        ? Array.isArray(status)
          ? [where('status', 'in', status)]
          : [where('status', '==', status)]
        : []
      const constraints: QueryConstraint[] = [
        where('projectId', '==', projectId),
        where('requestedBy.uid', '==', uid),
        ...statusConstraint,
        orderBy('createdAt', 'desc')
      ]
      if (pageParam) constraints.push(startAfter(pageParam))
      constraints.push(limit(PAGE_SIZE))

      const q = query(collection(db, COLLECTIONS.requests), ...constraints)
      const snap = await getDocs(q)
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PaymentRequest)
      return { items, lastDoc: snap.docs[snap.docs.length - 1] ?? null }
    },
    initialPageParam: null as QueryDocumentSnapshot<DocumentData> | null,
    getNextPageParam: (lastPage) =>
      lastPage.items.length < PAGE_SIZE ? undefined : lastPage.lastDoc,
    placeholderData: keepPreviousData,
    enabled: !!projectId && !!uid
  })
}

export function useRequest(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.requests.detail(id!),
    queryFn: async () => {
      const snap = await getDoc(doc(db, COLLECTIONS.requests, id!))
      if (!snap.exists()) return null
      return { id: snap.id, ...snap.data() } as PaymentRequest
    },
    enabled: !!id
  })
}

/**
 * Create multiple request docs atomically in one writeBatch. Used by the
 * currency-split flow so a mixed request's two single-currency docs both commit
 * or neither does. Returns the created doc ids in input order.
 */
export function useCreateRequests() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (
      requests: Array<Omit<PaymentRequest, 'id' | 'createdAt'> & { createdAt?: unknown }>
    ) => {
      const batch = writeBatch(db)
      const refs = requests.map(() => doc(collection(db, COLLECTIONS.requests)))
      requests.forEach((data, i) => {
        batch.set(refs[i], stripUndefined({ ...data, createdAt: serverTimestamp() }))
      })
      await batch.commit()
      return refs.map((r) => r.id)
    },
    onSuccess: (ids, variables) => {
      const projectId = variables[0]?.projectId
      if (!projectId) return
      for (const id of ids) invalidateRequestCaches(queryClient, projectId, id)
    }
  })
}

interface TransitionParams {
  requestId: string
  projectId: string
}

type Actor = { uid: string; name: string; email: string }

/**
 * Moves a request out of one of `from` inside a transaction; if someone else moved it
 * first the mutation fails with 'already_processed'.
 */
function useRequestTransition<P extends TransitionParams>(
  from: readonly RequestStatus[],
  update: (params: P, status: RequestStatus) => UpdateData<DocumentData>
) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (params: P) => {
      const ref = doc(db, COLLECTIONS.requests, params.requestId)
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref)
        if (!snap.exists()) throw new Error('not_found')
        const status: unknown = snap.get('status')
        if (!isRequestStatus(status) || !from.includes(status)) throw new Error('already_processed')
        tx.update(ref, update(params, status))
      })
    },
    onSettled: (_data, _error, variables) => {
      invalidateRequestCaches(queryClient, variables.projectId, variables.requestId)
    }
  })
}

export const useReviewRequest = () =>
  useRequestTransition<TransitionParams & { reviewer: Actor }>(['pending'], (p) => ({
    status: 'reviewed',
    reviewedBy: p.reviewer,
    reviewedAt: serverTimestamp()
  }))

export const useApproveRequest = () =>
  useRequestTransition<TransitionParams & { approver: Actor; signature: string }>(
    ['reviewed'],
    (p) => ({
      status: 'approved',
      approvedBy: p.approver,
      approvalSignature: p.signature,
      approvedAt: serverTimestamp()
    })
  )

type RejectParams = TransitionParams & { approver: Actor; rejectionReason: string }

export const useRejectRequest = () =>
  useRequestTransition<RejectParams>(['pending', 'reviewed'], (p, status) =>
    buildRejectUpdate(status, p.approver, p.rejectionReason, serverTimestamp())
  )

export const useForceRejectRequest = () =>
  useRequestTransition<RejectParams>(['approved'], (p) =>
    buildForceRejectUpdate(p.approver, p.rejectionReason, serverTimestamp())
  )

export const useCancelRequest = () =>
  useRequestTransition<TransitionParams>(['pending'], () => ({ status: 'cancelled' }))

/** Super-admin only: roll back an approved request to reviewed (clears approval fields) */
export const useRollbackApproval = () =>
  useRequestTransition<TransitionParams>(['approved'], () => ({
    status: 'reviewed',
    approvedBy: null,
    approvalSignature: null,
    approvedAt: null
  }))

/** Storage files stay: resubmissions reuse the original's receipt paths; the project purge removes them. */
export function useDeleteRequest() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (params: { request: PaymentRequest; projectId: string }) => {
      const { request } = params

      const resubQuery = query(
        collection(db, COLLECTIONS.requests),
        where('originalRequestId', '==', request.id)
      )
      const resubSnap = await getDocs(resubQuery)
      const resubIds = resubSnap.docs.map((d) => d.id)

      const targetRef = doc(db, COLLECTIONS.requests, request.id)
      await runTransaction(db, async (tx) => {
        const targetSnap = await tx.get(targetRef)
        if (!targetSnap.exists()) throw new Error('not_found')
        const targetData = targetSnap.data()
        const status = targetData.status as PaymentRequest['status']
        if (!DELETABLE_STATUSES.includes(status)) {
          throw new Error('not_deletable')
        }
        for (const childId of resubIds) {
          const childRef = doc(db, COLLECTIONS.requests, childId)
          const childSnap = await tx.get(childRef)
          if (!childSnap.exists()) continue
          if (childSnap.data().originalRequestId === request.id) {
            tx.update(childRef, { originalRequestId: null })
          }
        }
        tx.delete(targetRef)
      })
    },
    onSuccess: (_data, variables) => {
      invalidateRequestCaches(queryClient, variables.projectId, variables.request.id)
    }
  })
}

/** A missing key inherits the project default; an empty object clears all overrides. */
export function useUpdateRequestReceiptDisplaySizes() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (params: {
      requestId: string
      projectId: string
      receiptDisplaySizes: ReceiptDisplaySizes
    }) => {
      await updateDoc(doc(db, COLLECTIONS.requests, params.requestId), {
        receiptDisplaySizes: params.receiptDisplaySizes
      })
    },
    onSuccess: (_data, variables) => {
      invalidateRequestCaches(queryClient, variables.projectId, variables.requestId)
    }
  })
}
