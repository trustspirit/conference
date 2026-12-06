import {
  useQuery,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  keepPreviousData
} from '@tanstack/react-query'
import {
  collection,
  deleteField,
  getDocs,
  getDoc,
  doc,
  query,
  where,
  orderBy,
  runTransaction,
  serverTimestamp,
  limit,
  startAfter,
  QueryDocumentSnapshot,
  DocumentData,
  QueryConstraint
} from 'firebase/firestore'
import { db } from '@conference/firebase'
import { queryKeys } from './queryKeys'
import type { Settlement, Committee, PaymentRequest, AppUser } from '../../types'
import {
  requestIdsHeldElsewhere,
  chunk,
  SettlementRevertBlockedError
} from '../../lib/settlementRevert'
import { COLLECTIONS } from '../../../functions/src/shared/collections'
import { isRequestStatus } from '../../../functions/src/shared/requestStatus'

const PAGE_SIZE = 20
// Firestore caps `in` and `array-contains-any` filters at 30 values.
const IN_QUERY_LIMIT = 30

function toSettlements(docs: QueryDocumentSnapshot<DocumentData>[]) {
  return docs.map((d) => ({ id: d.id, ...d.data() }) as Settlement)
}

const committeeFilter = (committee?: Committee) =>
  committee ? [where('committee', '==', committee)] : []

async function fetchBatchDocs(projectId: string, batchId: string, committee?: Committee) {
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.settlements),
      where('projectId', '==', projectId),
      where('batchId', '==', batchId),
      ...committeeFilter(committee)
    )
  )
  return toSettlements(snap.docs)
}

/** Every settlement doc of the given batches (all payees), regardless of list pagination. */
export async function fetchSettlementsByBatchIds(
  projectId: string,
  batchIds: string[],
  committee?: Committee
): Promise<Settlement[]> {
  const snaps = await Promise.all(
    chunk([...new Set(batchIds)], IN_QUERY_LIMIT).map((ids) =>
      getDocs(
        query(
          collection(db, COLLECTIONS.settlements),
          where('projectId', '==', projectId),
          where('batchId', 'in', ids),
          ...committeeFilter(committee)
        )
      )
    )
  )
  return snaps.flatMap((snap) => toSettlements(snap.docs))
}

function fetchSettlementsListing(projectId: string, requestIds: string[]) {
  return Promise.all(
    chunk(requestIds, IN_QUERY_LIMIT).map((ids) =>
      getDocs(
        query(
          collection(db, COLLECTIONS.settlements),
          where('projectId', '==', projectId),
          where('requestIds', 'array-contains-any', ids)
        )
      )
    )
  ).then((snaps) => snaps.flatMap((snap) => toSettlements(snap.docs)))
}

export function useRequestSettlementId(
  projectId: string | undefined,
  requestId: string | undefined,
  enabled: boolean,
  committee?: Committee
) {
  return useQuery({
    queryKey: queryKeys.settlements.byRequest(projectId!, requestId!, committee),
    queryFn: async () => {
      const snap = await getDocs(
        query(
          collection(db, COLLECTIONS.settlements),
          where('projectId', '==', projectId),
          where('requestIds', 'array-contains', requestId),
          ...committeeFilter(committee),
          limit(1)
        )
      )
      return snap.docs[0]?.id ?? null
    },
    enabled: enabled && !!projectId && !!requestId
  })
}

export function useInfiniteSettlements(projectId: string | undefined, committee?: Committee) {
  return useInfiniteQuery({
    queryKey: queryKeys.settlements.infinite(projectId!, committee),
    queryFn: async ({ pageParam }) => {
      const constraints: QueryConstraint[] = [
        where('projectId', '==', projectId),
        orderBy('createdAt', 'desc')
      ]
      if (committee) constraints.push(where('committee', '==', committee))
      if (pageParam) constraints.push(startAfter(pageParam))
      constraints.push(limit(PAGE_SIZE))

      const q = query(collection(db, COLLECTIONS.settlements), ...constraints)
      const snap = await getDocs(q)
      const items = toSettlements(snap.docs)
      const lastDoc = snap.docs[snap.docs.length - 1] ?? null
      const hasMore = snap.docs.length === PAGE_SIZE

      // The list groups docs by batch, so a batch cut by the page boundary would
      // show partial totals. Pull the rest of the trailing batch into this page;
      // the next page's overlap is de-duplicated by id when grouping.
      const trailingBatchId = items[items.length - 1]?.batchId
      if (hasMore && trailingBatchId) {
        const seen = new Set(items.map((s) => s.id))
        const rest = await fetchBatchDocs(projectId!, trailingBatchId, committee)
        for (const s of rest) {
          if (seen.has(s.id)) continue
          items.push(s)
        }
      }
      return { items, lastDoc, hasMore }
    },
    initialPageParam: null as QueryDocumentSnapshot<DocumentData> | null,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.lastDoc : undefined),
    placeholderData: keepPreviousData,
    enabled: !!projectId
  })
}

export function useSettlement(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.settlements.detail(id!),
    queryFn: async () => {
      const snap = await getDoc(doc(db, COLLECTIONS.settlements, id!))
      if (!snap.exists()) return null
      return { id: snap.id, ...snap.data() } as Settlement
    },
    enabled: !!id
  })
}

export function useSettlementBatch(
  batchId: string | undefined,
  projectId: string | undefined,
  committee?: Committee
) {
  return useQuery({
    queryKey: queryKeys.settlements.batch(projectId!, batchId!, committee),
    queryFn: () => fetchBatchDocs(projectId!, batchId!, committee),
    enabled: !!batchId && !!projectId
  })
}

/**
 * requestId → request date. A request that is missing or unreadable is left out
 * so one bad doc does not abort a whole export.
 */
export async function fetchRequestDatesByIds(ids: string[]): Promise<Map<string, string>> {
  const results = await Promise.all(
    ids.map(async (id) => {
      try {
        const snap = await getDoc(doc(db, COLLECTIONS.requests, id))
        if (!snap.exists()) return null
        return [id, (snap.data().date as string) ?? ''] as [string, string]
      } catch (err) {
        console.warn('Failed to load request date:', id, err)
        return null
      }
    })
  )
  return new Map(results.filter((r): r is [string, string] => r !== null))
}

/** Original requests behind a settlement report (keeps per-request approval signatures). */
export function useRequestsByIds(requestIds: string[]) {
  return useQuery({
    queryKey: queryKeys.requests.byIds(requestIds),
    queryFn: async () => {
      if (requestIds.length === 0) return []
      const results = await Promise.all(
        requestIds.map(async (id) => {
          const snap = await getDoc(doc(db, COLLECTIONS.requests, id))
          if (!snap.exists()) return null
          return { id: snap.id, ...snap.data() } as PaymentRequest
        })
      )
      return results.filter((r): r is PaymentRequest => r !== null)
    },
    enabled: requestIds.length > 0
  })
}

/** Payee profiles, for bank book URLs in settlement reports. */
export function useUsersByUids(uids: string[]) {
  const uniqueUids = [...new Set(uids)].sort()
  return useQuery({
    queryKey: ['users', 'byUids', ...uniqueUids],
    queryFn: async () => {
      const map = new Map<string, AppUser>()
      await Promise.all(
        uniqueUids.map(async (uid) => {
          try {
            const snap = await getDoc(doc(db, COLLECTIONS.users, uid))
            if (snap.exists()) map.set(uid, { uid, ...snap.data() } as AppUser)
          } catch {
            // A missing profile only hides that payee's bank book fallback.
          }
        })
      )
      return map
    },
    enabled: uniqueUids.length > 0
  })
}

export function useCreateSettlement() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (params: {
      projectId: string
      settlements: Array<Omit<Settlement, 'id' | 'createdAt'>>
    }) => {
      await runTransaction(db, async (tx) => {
        const allRequestIds = params.settlements.flatMap((s) => s.requestIds)
        const requestSnaps = await Promise.all(
          allRequestIds.map((id) => tx.get(doc(db, COLLECTIONS.requests, id)))
        )
        for (const snap of requestSnaps) {
          if (!snap.exists()) throw new Error(`Request ${snap.id} not found`)
          const status: unknown = snap.get('status')
          if (!(isRequestStatus(status) && status === 'approved')) {
            throw new Error(`Request ${snap.id} is no longer approved (status: ${status})`)
          }
        }

        for (const settlement of params.settlements) {
          const settlementRef = doc(collection(db, COLLECTIONS.settlements))
          tx.set(settlementRef, {
            ...settlement,
            createdAt: serverTimestamp()
          })

          for (const requestId of settlement.requestIds) {
            tx.update(doc(db, COLLECTIONS.requests, requestId), { status: 'settled' })
          }
        }
      })
    },
    onSuccess: async (_data, variables) => {
      // type: 'all' + await so the destination page (/admin/settlements) sees
      // fresh data immediately after navigation, not stale-with-background-refetch.
      await Promise.all([
        queryClient.refetchQueries({
          queryKey: ['requests', variables.projectId],
          type: 'all'
        }),
        queryClient.refetchQueries({
          queryKey: ['settlements', variables.projectId],
          type: 'all'
        }),
        queryClient.refetchQueries({
          queryKey: queryKeys.dashboard.stats(variables.projectId),
          type: 'all'
        }),
        queryClient.refetchQueries({
          queryKey: queryKeys.budget.usage(variables.projectId),
          type: 'all'
        })
      ])
    },
    // A request that left 'approved' fails the transaction; refresh so it drops out of the list.
    onError: (_error, variables) => {
      queryClient.invalidateQueries({ queryKey: ['requests', variables.projectId] })
      queryClient.invalidateQueries({ queryKey: ['settlements', variables.projectId] })
    }
  })
}

/**
 * Delete every settlement doc of a batch and return its 'settled' requests to
 * 'approved'. super_admin only; the caller checks.
 */
export function useRevertSettlementBatch() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (params: {
      batchId: string
      projectId: string
    }): Promise<{ deletedSettlementIds: string[] }> => {
      // Client transactions cannot run queries, so the docs are located first.
      const batchDocs = await fetchBatchDocs(params.projectId, params.batchId)
      if (batchDocs.length === 0) throw new Error('Settlement batch not found')

      const settlementIds = batchDocs.map((s) => s.id)
      const requestIds = [...new Set(batchDocs.flatMap((s) => s.requestIds ?? []))]
      const heldElsewhere = requestIdsHeldElsewhere(
        await fetchSettlementsListing(params.projectId, requestIds),
        settlementIds
      )
      // A legacy mixed-currency request is paid by docs in two batches. Reverting
      // only one would either re-open the paid half or strand the reverted half,
      // so the other batch has to be reverted first.
      const blockingSettlementIds = [
        ...new Set(requestIds.flatMap((id) => heldElsewhere.get(id) ?? []))
      ]
      if (blockingSettlementIds.length > 0) {
        throw new SettlementRevertBlockedError(blockingSettlementIds)
      }

      // Op-count guard: reads (settlements + requests) + writes (deletes + updates).
      const totalOps = (settlementIds.length + requestIds.length) * 2
      if (totalOps > 500) {
        throw new Error('Batch too large to revert in a single transaction')
      }

      await runTransaction(db, async (tx) => {
        const settlementRefs = settlementIds.map((id) => doc(db, COLLECTIONS.settlements, id))
        const requestRefs = requestIds.map((id) => doc(db, COLLECTIONS.requests, id))

        const settlementSnaps = await Promise.all(settlementRefs.map((ref) => tx.get(ref)))
        const requestSnaps = await Promise.all(requestRefs.map((ref) => tx.get(ref)))

        for (const snap of requestSnaps) {
          if (!snap.exists()) continue
          const data = snap.data()
          if (data.status !== 'settled' || data.projectId !== params.projectId) continue
          tx.update(snap.ref, {
            status: 'approved',
            ...('settlementId' in data && { settlementId: deleteField() })
          })
        }

        for (const snap of settlementSnaps) {
          if (snap.exists()) tx.delete(snap.ref)
        }
      })

      return { deletedSettlementIds: settlementIds }
    },
    onSuccess: async (data, variables) => {
      // The detail key (`['settlements', id]`) shares no prefix with the
      // project-scoped keys refetched below, so deleted docs must be dropped explicitly.
      for (const id of data.deletedSettlementIds) {
        queryClient.removeQueries({ queryKey: queryKeys.settlements.detail(id), exact: true })
      }

      // type: 'all' + await so the destination page (/admin/settlements) sees
      // fresh data immediately after navigation, not stale-with-background-refetch.
      await Promise.all([
        queryClient.refetchQueries({
          queryKey: ['requests', variables.projectId],
          type: 'all'
        }),
        queryClient.refetchQueries({
          queryKey: ['settlements', variables.projectId],
          type: 'all'
        }),
        queryClient.refetchQueries({
          queryKey: queryKeys.dashboard.stats(variables.projectId),
          type: 'all'
        }),
        queryClient.refetchQueries({
          queryKey: queryKeys.budget.usage(variables.projectId),
          type: 'all'
        })
      ])
    }
  })
}
