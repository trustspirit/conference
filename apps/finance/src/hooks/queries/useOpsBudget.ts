import { useMemo, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  serverTimestamp,
  onSnapshot,
  Timestamp,
  QueryDocumentSnapshot,
  DocumentData,
  FieldValue,
  query,
  where,
  getDocs,
  writeBatch
} from 'firebase/firestore'
import { db } from '@conference/firebase'
import { firestoreToDate } from '../../lib/utils'
import { queryKeys } from './queryKeys'
import type { OpsBudgetCategory, OpsBudgetInclusion } from '../../types'
import { useRequestsByStatus } from './useRequests'
import {
  diffIncludableItems,
  inclusionId,
  itemSnapshot,
  withLiveRequests
} from '../../components/dashboard/opsBudgetSelectors'
import { COLLECTIONS } from '../../../functions/src/shared/collections'

const INCLUDABLE_REQUEST_STATUSES = ['approved', 'settled'] as const
const OPERATIONS_ONLY = { committee: 'operations' } as const

export function mapInclusionDoc(id: string, data: DocumentData): OpsBudgetInclusion {
  const addedAt = data.addedAt
  return {
    id,
    categoryId: data.categoryId,
    requestId: data.requestId,
    itemIndex: data.itemIndex,
    snapshot: data.snapshot,
    addedBy: data.addedBy,
    addedAt:
      addedAt instanceof Timestamp
        ? addedAt.toDate()
        : addedAt?.toDate
          ? addedAt.toDate()
          : new Date()
  }
}

export function mapInclusionDocs(
  docs: ReadonlyArray<QueryDocumentSnapshot<DocumentData>>
): OpsBudgetInclusion[] {
  return docs.map((d) => mapInclusionDoc(d.id, d.data()))
}

// One live onSnapshot listener per (queryClient, projectId), shared by every hook
// instance (OpsBudgetTab and the picker hooks mount it several times at once).

type SnapshotResult = { data: OpsBudgetInclusion[] } | { error: unknown }

interface SubEntry {
  count: number
  unsub: () => void
  latest: SnapshotResult | undefined
  surfaceErrorOnce: boolean
  waiters: Array<(result: SnapshotResult) => void>
}

const subscriptions = new WeakMap<QueryClient, Map<string, SubEntry>>()

function listen(queryClient: QueryClient, projectId: string, entry: SubEntry): void {
  const key = queryKeys.opsBudget.inclusions(projectId)
  const settle = (result: SnapshotResult) => {
    const hadResult = entry.latest !== undefined
    entry.latest = result
    const waiters = entry.waiters
    entry.waiters = []
    waiters.forEach((resolve) => resolve(result))
    return hadResult
  }

  entry.unsub = onSnapshot(
    collection(db, COLLECTIONS.projects, projectId, COLLECTIONS.opsBudgetInclusions),
    (snap) => {
      const data = mapInclusionDocs(snap.docs)
      settle({ data })
      queryClient.setQueryData(key, data)
    },
    (error) => {
      const hadResult = settle({ error })
      // A listener that already delivered data has no pending queryFn to reject, so
      // refetch to move the query into its error state (cached data is kept).
      if (hadResult) {
        entry.surfaceErrorOnce = true
        void queryClient.refetchQueries({ queryKey: key, exact: true })
      }
    }
  )
}

function acquireSub(queryClient: QueryClient, projectId: string): SubEntry {
  let perClient = subscriptions.get(queryClient)
  if (!perClient) {
    perClient = new Map()
    subscriptions.set(queryClient, perClient)
  }

  const existing = perClient.get(projectId)
  if (existing) {
    existing.count++
    return existing
  }

  const entry: SubEntry = {
    count: 1,
    unsub: () => {},
    latest: undefined,
    surfaceErrorOnce: false,
    waiters: []
  }
  perClient.set(projectId, entry)
  listen(queryClient, projectId, entry)
  return entry
}

function releaseSub(queryClient: QueryClient, projectId: string): void {
  const perClient = subscriptions.get(queryClient)
  const entry = perClient?.get(projectId)
  if (!perClient || !entry) return
  entry.count--
  if (entry.count <= 0) {
    entry.unsub()
    perClient.delete(projectId)
  }
}

function unwrap(result: SnapshotResult): OpsBudgetInclusion[] {
  if ('error' in result) throw result.error
  return result.data
}

async function fetchInclusionsFromListener(
  queryClient: QueryClient,
  projectId: string
): Promise<OpsBudgetInclusion[]> {
  const entry = acquireSub(queryClient, projectId)
  try {
    // Firestore closes a listener after an error, so a retry has to open a new one.
    if (entry.latest && 'error' in entry.latest && entry.surfaceErrorOnce) {
      entry.surfaceErrorOnce = false
      return unwrap(entry.latest)
    }
    if (entry.latest && 'error' in entry.latest) {
      entry.unsub()
      entry.latest = undefined
      listen(queryClient, projectId, entry)
    }
    if (entry.latest) return unwrap(entry.latest)
    const result = await new Promise<SnapshotResult>((resolve) => entry.waiters.push(resolve))
    return unwrap(result)
  } finally {
    releaseSub(queryClient, projectId)
  }
}

/**
 * Realtime `${COLLECTIONS.projects}/{pid}/${COLLECTIONS.opsBudgetInclusions}`. The query stays pending until the
 * first snapshot arrives and surfaces listener errors; later snapshots are written
 * straight into the cache (the same key the optimistic mutations update).
 */
export function useOpsBudgetInclusions(projectId: string | undefined) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!projectId) return
    acquireSub(queryClient, projectId)
    return () => releaseSub(queryClient, projectId)
  }, [projectId, queryClient])

  return useQuery<OpsBudgetInclusion[]>({
    queryKey: projectId
      ? queryKeys.opsBudget.inclusions(projectId)
      : ['opsBudget', 'none', 'inclusions'],
    queryFn: () => fetchInclusionsFromListener(queryClient, projectId!),
    enabled: !!projectId,
    staleTime: Infinity
  })
}

/** Inclusions joined with their live requests (see withLiveRequests). */
export function useLiveOpsBudgetInclusions(projectId: string | undefined) {
  const requests = useRequestsByStatus(projectId, INCLUDABLE_REQUEST_STATUSES, OPERATIONS_ONLY)
  const inclusions = useOpsBudgetInclusions(projectId)

  const data = useMemo(
    () =>
      requests.data && inclusions.data
        ? withLiveRequests(inclusions.data, requests.data)
        : undefined,
    [requests.data, inclusions.data]
  )

  return { data, error: inclusions.error ?? requests.error }
}

/**
 * Computed list of items eligible for inclusion: operations-committee requests
 * in approved+settled status minus items already included anywhere.
 * Depends on `useRequestsByStatus` (cached and shared between the ops budget views).
 */
export function useOpsBudgetIncludableItems(projectId: string | undefined) {
  const requests = useRequestsByStatus(projectId, INCLUDABLE_REQUEST_STATUSES, OPERATIONS_ONLY)
  const inclusions = useOpsBudgetInclusions(projectId)

  const data = useMemo(() => {
    if (!requests.data || !inclusions.data) return []
    return diffIncludableItems(requests.data, inclusions.data)
  }, [requests.data, inclusions.data])

  return {
    data,
    isLoading: requests.isLoading || inclusions.isLoading,
    error: requests.error ?? inclusions.error
  }
}

export interface AnnotatedOperationsItem {
  requestId: string
  itemIndex: number
  snapshot: OpsBudgetInclusion['snapshot']
  source: {
    requestCreatedAt: Date | { toDate: () => Date }
    requestStatus: import('../../types').RequestStatus
  }
  /** null = not yet included anywhere; string = categoryId it belongs to */
  assignedCategoryId: string | null
}

export function annotateAllOperationsItems(
  requests: import('../../types').PaymentRequest[],
  inclusions: OpsBudgetInclusion[]
): AnnotatedOperationsItem[] {
  const categoryByInclusionId = new Map<string, string>()
  for (const inc of inclusions) {
    categoryByInclusionId.set(inc.id, inc.categoryId)
  }

  const INCLUDABLE = new Set<import('../../types').RequestStatus>(['approved', 'settled'])
  const out: AnnotatedOperationsItem[] = []

  for (const req of requests) {
    if (req.committee !== 'operations') continue
    if (!INCLUDABLE.has(req.status)) continue
    req.items.forEach((_, itemIndex) => {
      out.push({
        requestId: req.id,
        itemIndex,
        snapshot: itemSnapshot(req, itemIndex)!,
        source: {
          requestCreatedAt: req.createdAt,
          requestStatus: req.status
        },
        assignedCategoryId: categoryByInclusionId.get(inclusionId(req.id, itemIndex)) ?? null
      })
    })
  }

  return out.sort((a, b) => {
    const dt =
      firestoreToDate(b.source.requestCreatedAt).getTime() -
      firestoreToDate(a.source.requestCreatedAt).getTime()
    if (dt !== 0) return dt
    const cmp = a.requestId.localeCompare(b.requestId)
    if (cmp !== 0) return cmp
    return a.itemIndex - b.itemIndex
  })
}

/**
 * Like useOpsBudgetIncludableItems but includes already-included items,
 * annotated with their categoryId. Used by the picker's "show included" toggle.
 */
export function useOpsBudgetAllOperationsItems(projectId: string | undefined) {
  const requests = useRequestsByStatus(projectId, INCLUDABLE_REQUEST_STATUSES, OPERATIONS_ONLY)
  const inclusions = useOpsBudgetInclusions(projectId)

  const data = useMemo(() => {
    if (!requests.data || !inclusions.data) return []
    return annotateAllOperationsItems(requests.data, inclusions.data)
  }, [requests.data, inclusions.data])

  return {
    data,
    isLoading: requests.isLoading || inclusions.isLoading,
    error: requests.error ?? inclusions.error
  }
}

interface AddInclusionParams {
  projectId: string
  categoryId: string
  requestId: string
  itemIndex: number
  snapshot: OpsBudgetInclusion['snapshot']
  addedBy: { uid: string; name: string; email: string }
}

export function useAddInclusion() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (p: AddInclusionParams) => {
      const id = inclusionId(p.requestId, p.itemIndex)
      const ref = doc(db, COLLECTIONS.projects, p.projectId, COLLECTIONS.opsBudgetInclusions, id)
      await setDoc(ref, {
        categoryId: p.categoryId,
        requestId: p.requestId,
        itemIndex: p.itemIndex,
        snapshot: p.snapshot,
        addedBy: p.addedBy,
        addedAt: serverTimestamp()
      })
    },
    onMutate: async (p) => {
      const key = queryKeys.opsBudget.inclusions(p.projectId)
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<OpsBudgetInclusion[]>(key) ?? []
      const optimistic: OpsBudgetInclusion = {
        id: inclusionId(p.requestId, p.itemIndex),
        categoryId: p.categoryId,
        requestId: p.requestId,
        itemIndex: p.itemIndex,
        snapshot: p.snapshot,
        addedBy: p.addedBy,
        addedAt: new Date()
      }
      queryClient.setQueryData<OpsBudgetInclusion[]>(key, [...previous, optimistic])
      return { previous }
    },
    onError: (_err, p, ctx) => {
      if (ctx?.previous !== undefined) {
        queryClient.setQueryData(queryKeys.opsBudget.inclusions(p.projectId), ctx.previous)
      }
    }
    // No onSettled invalidation: the shared onSnapshot listener reconciles the cache.
  })
}

interface RemoveInclusionParams {
  projectId: string
  inclusionId: string
}

export function useRemoveInclusion() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (p: RemoveInclusionParams) => {
      const ref = doc(
        db,
        COLLECTIONS.projects,
        p.projectId,
        COLLECTIONS.opsBudgetInclusions,
        p.inclusionId
      )
      await deleteDoc(ref)
    },
    onMutate: async (p) => {
      const key = queryKeys.opsBudget.inclusions(p.projectId)
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<OpsBudgetInclusion[]>(key) ?? []
      queryClient.setQueryData<OpsBudgetInclusion[]>(
        key,
        previous.filter((i) => i.id !== p.inclusionId)
      )
      return { previous }
    },
    onError: (_err, p, ctx) => {
      if (ctx?.previous !== undefined) {
        queryClient.setQueryData(queryKeys.opsBudget.inclusions(p.projectId), ctx.previous)
      }
    }
    // No onSettled invalidation: the shared onSnapshot listener reconciles the cache.
  })
}

interface DeleteCategoryWithInclusionsParams {
  projectId: string
  categoryId: string
  nextCategories: OpsBudgetCategory[]
  updatedBy: { uid: string; name: string; email: string }
  totalKrw?: number
}

export function useDeleteCategoryWithInclusions() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (p: DeleteCategoryWithInclusionsParams) => {
      const colRef = collection(
        db,
        COLLECTIONS.projects,
        p.projectId,
        COLLECTIONS.opsBudgetInclusions
      )
      const q = query(colRef, where('categoryId', '==', p.categoryId))
      const snap = await getDocs(q)

      const batch = writeBatch(db)
      const projectRef = doc(db, COLLECTIONS.projects, p.projectId)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const opsBudgetPayload: any = {
        opsBudget: {
          categories: p.nextCategories,
          updatedAt: serverTimestamp(),
          updatedBy: p.updatedBy,
          ...(p.totalKrw !== undefined ? { totalKrw: p.totalKrw } : {})
        }
      }
      batch.set(projectRef, opsBudgetPayload, { merge: true })
      for (const d of snap.docs) {
        batch.delete(d.ref)
      }
      await batch.commit()
    },
    onMutate: async (p) => {
      const incKey = queryKeys.opsBudget.inclusions(p.projectId)
      await queryClient.cancelQueries({ queryKey: incKey })
      const previous = queryClient.getQueryData<OpsBudgetInclusion[]>(incKey) ?? []
      queryClient.setQueryData<OpsBudgetInclusion[]>(
        incKey,
        previous.filter((i) => i.categoryId !== p.categoryId)
      )
      return { previous }
    },
    onError: (_e, p, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(queryKeys.opsBudget.inclusions(p.projectId), ctx.previous)
      }
    },
    onSettled: (_d, _e, vars) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.opsBudget.inclusions(vars.projectId) })
      queryClient.invalidateQueries({
        queryKey: queryKeys.opsBudget.includableItems(vars.projectId)
      })
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.detail(vars.projectId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() })
    }
  })
}

interface UpdateCategoriesParams {
  projectId: string
  categories: OpsBudgetCategory[]
  /** Omitted → the stored total is preserved by the merge write. */
  totalKrw?: number
  updatedBy: { uid: string; name: string; email: string }
}

export function useUpdateOpsBudgetCategories() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (p: UpdateCategoriesParams) => {
      const ref = doc(db, COLLECTIONS.projects, p.projectId)
      const payload: {
        opsBudget: {
          categories: OpsBudgetCategory[]
          totalKrw?: number
          updatedAt: FieldValue
          updatedBy: { uid: string; name: string; email: string }
        }
      } = {
        opsBudget: {
          categories: p.categories,
          updatedAt: serverTimestamp(),
          updatedBy: p.updatedBy,
          ...(p.totalKrw !== undefined ? { totalKrw: p.totalKrw } : {})
        }
      }
      await setDoc(ref, payload, { merge: true })
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.detail(vars.projectId) })
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.root() })
    }
    // No optimistic update: the project listener reconciles the cache right after setDoc.
  })
}
