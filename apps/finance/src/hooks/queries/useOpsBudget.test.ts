import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createElement, type ReactNode } from 'react'
import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@conference/firebase', () => ({
  db: {}
}))
vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('firebase/firestore')>()
  return {
    ...actual,
    collection: vi.fn(),
    doc: vi.fn(),
    setDoc: vi.fn(),
    deleteDoc: vi.fn(),
    serverTimestamp: vi.fn(),
    onSnapshot: vi.fn()
  }
})

import {
  mapInclusionDoc,
  mapInclusionDocs,
  annotateAllOperationsItems,
  useOpsBudgetInclusions,
  useAddInclusion
} from './useOpsBudget'
import { onSnapshot, setDoc, type Timestamp } from 'firebase/firestore'
import { queryKeys } from './queryKeys'

const ts = (d: string) => ({ toDate: () => new Date(d) }) as unknown as Timestamp

describe('mapInclusionDoc', () => {
  it('hydrates Firestore Timestamps to Date', () => {
    const out = mapInclusionDoc('r1__0', {
      categoryId: 'c1',
      requestId: 'r1',
      itemIndex: 0,
      snapshot: {
        amount: 100,
        amountUsd: 0,
        currency: 'KRW',
        budgetCode: 5862,
        description: 'x',
        payee: 'p',
        date: '2026-05-01',
        session: 'S1',
        requestStatus: 'approved'
      },
      addedBy: { uid: 'u', name: 'n', email: 'e' },
      addedAt: ts('2026-05-10')
    } as any)
    expect(out.id).toBe('r1__0')
    expect(out.addedAt).toBeInstanceOf(Date)
    expect(out.addedAt.toISOString().startsWith('2026-05-10')).toBe(true)
  })

  it('uses .toDate() when value is a real Timestamp instance', async () => {
    // Get the real (un-mocked) Timestamp via vi.importActual
    const { Timestamp: RealTimestamp } =
      await vi.importActual<typeof import('firebase/firestore')>('firebase/firestore')
    const real = RealTimestamp.fromDate(new Date('2026-05-10T00:00:00Z'))
    const out = mapInclusionDoc('r1__0', {
      categoryId: 'c1',
      requestId: 'r1',
      itemIndex: 0,
      snapshot: {
        amount: 100,
        amountUsd: 0,
        currency: 'KRW',
        budgetCode: 5862,
        description: 'x',
        payee: 'p',
        date: '2026-05-01',
        session: 'S1',
        requestStatus: 'approved'
      },
      addedBy: { uid: 'u', name: 'n', email: 'e' },
      addedAt: real
    } as any)
    expect(out.addedAt).toBeInstanceOf(Date)
    expect(out.addedAt.toISOString()).toBe('2026-05-10T00:00:00.000Z')
  })
})

describe('mapInclusionDocs', () => {
  it('maps an array', () => {
    const docs = [
      {
        id: 'a__0',
        data: () => ({
          categoryId: 'c1',
          requestId: 'a',
          itemIndex: 0,
          snapshot: {
            amount: 1,
            amountUsd: 0,
            currency: 'KRW',
            budgetCode: 5862,
            description: '',
            payee: '',
            date: '',
            session: '',
            requestStatus: 'approved'
          },
          addedBy: { uid: '', name: '', email: '' },
          addedAt: ts('2026-05-10')
        })
      }
    ] as any
    const out = mapInclusionDocs(docs)
    expect(out).toHaveLength(1)
    expect(out[0].requestId).toBe('a')
  })
})

describe('annotateAllOperationsItems', () => {
  const baseReq = (
    id: string,
    status: 'approved' | 'settled' | 'pending',
    committee: 'operations' | 'preparation'
  ) => ({
    id,
    projectId: 'p1',
    createdAt: new Date('2026-05-01'),
    status,
    payee: 'P',
    phone: '',
    bankName: '',
    bankAccount: '',
    date: '2026-05-01',
    session: 'S1',
    committee,
    items: [{ description: 'x', budgetCode: 5862, amount: 100, currency: 'KRW' as const }],
    totalAmount: 100,
    totalAmountUsd: 0,
    receipts: [],
    requestedBy: { uid: 'u', name: 'n', email: 'e' },
    reviewedBy: null,
    reviewedAt: null,
    approvedBy: null,
    requestedBySignature: null,
    approvalSignature: null,
    approvedAt: null,
    rejectionReason: null,
    settlementId: null,
    originalRequestId: null,
    comments: ''
  })

  const baseInclusion = (requestId: string, itemIndex: number, categoryId: string) => ({
    id: `${requestId}__${itemIndex}`,
    categoryId,
    requestId,
    itemIndex,
    snapshot: {
      amount: 100,
      amountUsd: 0,
      currency: 'KRW' as const,
      budgetCode: 5862,
      description: 'x',
      payee: 'P',
      date: '2026-05-01',
      session: 'S1',
      requestStatus: 'approved' as const
    },
    addedBy: { uid: 'u', name: 'n', email: 'e' },
    addedAt: new Date()
  })

  it('includes approved/settled operations items with null assignedCategoryId when not included', () => {
    const reqs = [baseReq('r1', 'approved', 'operations')] as any[]
    const inclusions: any[] = []
    const out = annotateAllOperationsItems(reqs, inclusions)
    expect(out).toHaveLength(1)
    expect(out[0].assignedCategoryId).toBeNull()
  })

  it('annotates already-included items with their categoryId', () => {
    const reqs = [baseReq('r1', 'approved', 'operations')] as any[]
    const inclusions = [baseInclusion('r1', 0, 'cat-A')]
    const out = annotateAllOperationsItems(reqs, inclusions)
    expect(out).toHaveLength(1)
    expect(out[0].assignedCategoryId).toBe('cat-A')
  })

  it('excludes non-operations and non-approved/settled requests', () => {
    const reqs = [
      baseReq('r1', 'pending', 'operations'),
      baseReq('r2', 'approved', 'preparation'),
      baseReq('r3', 'settled', 'operations')
    ] as any[]
    const out = annotateAllOperationsItems(reqs, [])
    expect(out.map((i: any) => i.requestId)).toEqual(['r3'])
  })
})

describe('useOpsBudgetInclusions', () => {
  type Listener = {
    next: (snap: { docs: unknown[] }) => void
    error: (err: unknown) => void
    unsub: ReturnType<typeof vi.fn>
  }
  let listeners: Listener[]

  beforeEach(() => {
    listeners = []
    vi.mocked(onSnapshot).mockReset()
    vi.mocked(onSnapshot).mockImplementation(((_ref: unknown, next: never, error: never) => {
      const unsub = vi.fn()
      listeners.push({ next, error, unsub })
      return unsub
    }) as never)
  })

  const inclusionDoc = (id: string, categoryId: string) => ({
    id,
    data: () => ({
      categoryId,
      requestId: id.split('__')[0],
      itemIndex: 0,
      snapshot: {},
      addedBy: { uid: 'u', name: 'n', email: 'e' },
      addedAt: ts('2026-05-10')
    })
  })

  function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children)
    return { client, wrapper }
  }

  it('stays loading until the first snapshot arrives', async () => {
    const { wrapper } = setup()
    const { result } = renderHook(() => useOpsBudgetInclusions('p1'), { wrapper })

    await waitFor(() => expect(listeners).toHaveLength(1))
    expect(result.current.isLoading).toBe(true)
    expect(result.current.data).toBeUndefined()

    act(() => listeners[0].next({ docs: [inclusionDoc('r1__0', 'c1')] }))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.map((i) => i.id)).toEqual(['r1__0'])
  })

  it('shares one listener between hook instances and closes it on unmount', async () => {
    const { wrapper } = setup()
    const { unmount } = renderHook(
      () => [useOpsBudgetInclusions('p1'), useOpsBudgetInclusions('p1')],
      { wrapper }
    )
    await waitFor(() => expect(listeners).toHaveLength(1))
    act(() => listeners[0].next({ docs: [] }))
    unmount()
    await waitFor(() => expect(listeners[0].unsub).toHaveBeenCalledTimes(1))
  })

  it('surfaces an error raised before the first snapshot', async () => {
    const { wrapper } = setup()
    const { result } = renderHook(() => useOpsBudgetInclusions('p1'), { wrapper })
    await waitFor(() => expect(listeners).toHaveLength(1))

    const failure = new Error('permission-denied')
    act(() => listeners[0].error(failure))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toBe(failure)
  })

  it('surfaces a later listener error while keeping the last data', async () => {
    const { wrapper } = setup()
    const { result } = renderHook(() => useOpsBudgetInclusions('p1'), { wrapper })
    await waitFor(() => expect(listeners).toHaveLength(1))
    act(() => listeners[0].next({ docs: [inclusionDoc('r1__0', 'c1')] }))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    act(() => listeners[0].error(new Error('unavailable')))

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.data).toHaveLength(1)
  })

  it('opens a new listener when the query is retried after an error', async () => {
    const { wrapper, client } = setup()
    // Read the fields during render: React Query re-renders only for tracked fields.
    const { result } = renderHook(
      () => {
        const { isError, isSuccess, data } = useOpsBudgetInclusions('p1')
        return { isError, isSuccess, data }
      },
      { wrapper }
    )
    await waitFor(() => expect(listeners).toHaveLength(1))
    act(() => listeners[0].error(new Error('unavailable')))
    await waitFor(() => expect(result.current.isError).toBe(true))

    act(() => {
      void client.refetchQueries({ queryKey: ['opsBudget', 'p1', 'inclusions'] })
    })
    await waitFor(() => expect(listeners).toHaveLength(2))
    act(() => listeners[1].next({ docs: [inclusionDoc('r1__0', 'c1')] }))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toHaveLength(1)
  })

  it('keeps optimistic adds working on the realtime cache key', async () => {
    vi.mocked(setDoc).mockResolvedValue(undefined)
    const { client, wrapper } = setup()
    const { result } = renderHook(
      () => ({ inclusions: useOpsBudgetInclusions('p1'), add: useAddInclusion() }),
      { wrapper }
    )
    await waitFor(() => expect(listeners).toHaveLength(1))
    act(() => listeners[0].next({ docs: [] }))
    await waitFor(() => expect(result.current.inclusions.isSuccess).toBe(true))

    await act(async () => {
      await result.current.add.mutateAsync({
        projectId: 'p1',
        categoryId: 'c1',
        requestId: 'r9',
        itemIndex: 2,
        snapshot: {} as never,
        addedBy: { uid: 'u', name: 'n', email: 'e' }
      })
    })

    expect(client.getQueryData(queryKeys.opsBudget.inclusions('p1'))).toEqual([
      expect.objectContaining({ id: 'r9__2', categoryId: 'c1' })
    ])
    await waitFor(() => expect(result.current.inclusions.data?.map((i) => i.id)).toEqual(['r9__2']))
  })
})
