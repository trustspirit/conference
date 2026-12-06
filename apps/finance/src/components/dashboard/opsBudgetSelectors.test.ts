import { describe, it, expect } from 'vitest'
import {
  computeCategoryTotals,
  diffIncludableItems,
  computeRedistributeContext,
  checkRedistribution,
  checkTotalReduction,
  effectiveTotalKrw,
  sortCategories,
  effectiveKrwForSnapshot,
  resolveUsdToKrwRate,
  withLiveRequests,
  type CategoryTotals
} from './opsBudgetSelectors'
import type { OpsBudgetCategory, OpsBudgetInclusion, PaymentRequest } from '../../types'

const baseInclusion = (overrides: Partial<OpsBudgetInclusion> = {}): OpsBudgetInclusion => ({
  id: 'r1__0',
  categoryId: 'c1',
  requestId: 'r1',
  itemIndex: 0,
  snapshot: {
    amount: 100000,
    amountUsd: 0,
    currency: 'KRW',
    budgetCode: 5862,
    description: 'x',
    payee: 'p',
    date: '2026-05-01',
    session: 'S1',
    requestStatus: 'approved'
  },
  addedBy: { uid: 'u1', name: 'n', email: 'e' },
  addedAt: new Date('2026-05-10'),
  ...overrides
})

describe('resolveUsdToKrwRate', () => {
  it('returns project.usdToKrwRate when set', () => {
    expect(resolveUsdToKrwRate({ usdToKrwRate: 1300 } as any)).toBe(1300)
  })
  it('returns 0 when unset', () => {
    expect(resolveUsdToKrwRate({} as any)).toBe(0)
    expect(resolveUsdToKrwRate(null)).toBe(0)
    expect(resolveUsdToKrwRate(undefined)).toBe(0)
  })
})

describe('computeCategoryTotals', () => {
  it('sums KRW and USD separately per category', () => {
    const cats: OpsBudgetCategory[] = [
      { id: 'c1', name: 'A', budgetCode: 5862, allocatedKrw: 500000, sortIndex: 0 },
      { id: 'c2', name: 'B', budgetCode: 5110, allocatedKrw: 200000, sortIndex: 1 }
    ]
    const incs: OpsBudgetInclusion[] = [
      baseInclusion({
        id: 'r1__0',
        categoryId: 'c1',
        snapshot: { ...baseInclusion().snapshot, amount: 100000 }
      }),
      baseInclusion({
        id: 'r1__1',
        categoryId: 'c1',
        snapshot: { ...baseInclusion().snapshot, amount: 50000 }
      }),
      baseInclusion({
        id: 'r2__0',
        categoryId: 'c2',
        snapshot: { ...baseInclusion().snapshot, amount: 0, amountUsd: 30, currency: 'USD' }
      })
    ]
    const totals = computeCategoryTotals(cats, incs)
    expect(totals.byCategory.c1).toEqual<CategoryTotals>({
      includedKrw: 150000,
      includedUsd: 0,
      remainingKrw: 350000,
      usageRatio: 150000 / 500000
    })
    expect(totals.byCategory.c2).toEqual<CategoryTotals>({
      includedKrw: 0,
      includedUsd: 30,
      remainingKrw: 200000,
      usageRatio: 0
    })
    expect(totals.grandTotalKrw).toBe(150000)
    expect(totals.grandTotalUsd).toBe(30)
    expect(totals.grandAllocatedKrw).toBe(700000)
    expect(totals.grandRemainingKrw).toBe(550000)
  })

  it('treats missing currency as KRW (legacy)', () => {
    const cats: OpsBudgetCategory[] = [
      { id: 'c1', name: 'A', budgetCode: 5862, allocatedKrw: 100000, sortIndex: 0 }
    ]
    const inc = baseInclusion()
    // Remove currency entirely (legacy data shape)
    const { currency: _drop, ...snapshotNoCurrency } = inc.snapshot
    const incs: OpsBudgetInclusion[] = [
      {
        ...inc,
        snapshot: { ...snapshotNoCurrency, amount: 40000 } as OpsBudgetInclusion['snapshot']
      }
    ]
    expect(computeCategoryTotals(cats, incs).byCategory.c1.includedKrw).toBe(40000)
  })

  it('marks overflow when included exceeds allocation', () => {
    const cats: OpsBudgetCategory[] = [
      { id: 'c1', name: 'A', budgetCode: 5862, allocatedKrw: 100000, sortIndex: 0 }
    ]
    const incs: OpsBudgetInclusion[] = [
      baseInclusion({ snapshot: { ...baseInclusion().snapshot, amount: 150000 } })
    ]
    const t = computeCategoryTotals(cats, incs).byCategory.c1
    expect(t.remainingKrw).toBe(-50000)
    expect(t.usageRatio).toBe(1.5)
  })

  it('returns empty totals for project with no categories', () => {
    expect(computeCategoryTotals([], []).grandAllocatedKrw).toBe(0)
  })
})

describe('diffIncludableItems', () => {
  const mkReq = (
    id: string,
    status: 'approved' | 'settled' | 'pending',
    committee: 'operations' | 'preparation',
    items: { amount: number; budgetCode: number; currency?: 'KRW' | 'USD'; description: string }[]
  ): PaymentRequest =>
    ({
      id,
      projectId: 'p1',
      createdAt: new Date(),
      status,
      payee: 'P',
      phone: '',
      bankName: '',
      bankAccount: '',
      date: '2026-05-01',
      session: 'S1',
      committee,
      items: items.map((it) => ({
        description: it.description,
        budgetCode: it.budgetCode,
        amount: it.amount,
        currency: it.currency
      })),
      totalAmount: items.reduce((s, it) => s + (it.currency === 'USD' ? 0 : it.amount), 0),
      totalAmountUsd: items.reduce((s, it) => s + (it.currency === 'USD' ? it.amount : 0), 0),
      receipts: [],
      requestedBy: { uid: 'u', name: 'n', email: 'e' },
      reviewedBy: null,
      reviewedAt: null,
      approvedBy: null,
      requestedBySignature: null,
      approvalSignature: null,
      approvedAt: null,
      rejectionReason: null,
      originalRequestId: null,
      comments: ''
    }) as PaymentRequest

  it('keeps only operations + approved/settled', () => {
    const reqs = [
      mkReq('rA', 'approved', 'operations', [{ amount: 1000, budgetCode: 5862, description: 'a' }]),
      mkReq('rB', 'pending', 'operations', [{ amount: 1000, budgetCode: 5862, description: 'b' }]),
      mkReq('rC', 'approved', 'preparation', [
        { amount: 1000, budgetCode: 5862, description: 'c' }
      ]),
      mkReq('rD', 'settled', 'operations', [{ amount: 1000, budgetCode: 5862, description: 'd' }])
    ]
    const out = diffIncludableItems(reqs, [])
    expect(out.map((i) => i.requestId).sort()).toEqual(['rA', 'rD'])
  })

  it('flattens to per-item entries with itemIndex', () => {
    const reqs = [
      mkReq('rA', 'approved', 'operations', [
        { amount: 100, budgetCode: 5862, description: 'a' },
        { amount: 200, budgetCode: 5110, description: 'b' }
      ])
    ]
    const out = diffIncludableItems(reqs, [])
    expect(out).toHaveLength(2)
    expect(out[0]).toMatchObject({ requestId: 'rA', itemIndex: 0 })
    expect(out[1]).toMatchObject({ requestId: 'rA', itemIndex: 1 })
  })

  it('excludes items already included in any category', () => {
    const reqs = [
      mkReq('rA', 'approved', 'operations', [
        { amount: 100, budgetCode: 5862, description: 'a' },
        { amount: 200, budgetCode: 5862, description: 'b' }
      ])
    ]
    const incs: OpsBudgetInclusion[] = [
      baseInclusion({ id: 'rA__0', requestId: 'rA', itemIndex: 0 })
    ]
    const out = diffIncludableItems(reqs, incs)
    expect(out).toHaveLength(1)
    expect(out[0].itemIndex).toBe(1)
  })

  it('handles Firestore Timestamp objects for createdAt (no .getTime)', () => {
    const mkReqTs = (id: string, isoDate: string): PaymentRequest => ({
      ...mkReq(id, 'approved', 'operations', [{ amount: 100, budgetCode: 5862, description: 'a' }]),
      createdAt: { toDate: () => new Date(isoDate) } as unknown as Date
    })
    const reqs = [mkReqTs('older', '2026-01-01'), mkReqTs('newer', '2026-06-01')]
    const out = diffIncludableItems(reqs, [])
    expect(out[0].requestId).toBe('newer')
    expect(out[1].requestId).toBe('older')
  })

  it('withLiveRequests: an included request later force-rejected stops counting and is flagged', () => {
    const cats: OpsBudgetCategory[] = [
      { id: 'c1', name: 'A', budgetCode: 5862, allocatedKrw: 500000, sortIndex: 0 }
    ]
    const inclusions = [
      baseInclusion({ id: 'r1__0', requestId: 'r1' }),
      baseInclusion({ id: 'r2__0', requestId: 'r2' })
    ]
    const live = [
      mkReq('r1', 'approved', 'operations', [{ amount: 70000, budgetCode: 5862, description: 'a' }])
    ]
    const out = withLiveRequests(inclusions, live)
    expect(out.map((i) => i.stale ?? false)).toEqual([false, true])
    expect(out[1].snapshot.amount).toBe(100000)
    expect(computeCategoryTotals(cats, out).grandTotalKrw).toBe(70000)
  })

  it('withLiveRequests: an index that now points at a different item is flagged', () => {
    const out = withLiveRequests(
      [baseInclusion({ id: 'r1__0', requestId: 'r1' })],
      [
        mkReq('r1', 'approved', 'operations', [
          { amount: 50000, budgetCode: 5110, description: 'b' }
        ])
      ]
    )
    expect(out[0].stale).toBe(true)
  })
})

describe('computeRedistributeContext', () => {
  const cats: OpsBudgetCategory[] = [
    { id: 'c1', name: 'A', budgetCode: 5862, allocatedKrw: 1000, sortIndex: 0 },
    { id: 'c2', name: 'B', budgetCode: 5110, allocatedKrw: 2000, sortIndex: 1 }
  ]

  it('excludes the draft category from the pool when editing', () => {
    // Editing c1 (currently 1000) to 4000; others = [c2 with 2000]
    const ctx = computeRedistributeContext(cats, { id: 'c1', allocatedKrw: 4000 }, 5000, new Map())
    expect(ctx.availablePool.map((p) => p.id)).toEqual(['c2'])
    // newSum = 2000 + 4000 = 6000; deficit = 6000 - 5000 = 1000
    expect(ctx.deficit).toBe(1000)
  })

  it('caps each pool entry at its unspent budget and drops fully spent ones', () => {
    const three = [...cats, { ...cats[1], id: 'c3', name: 'C' }]
    const ctx = computeRedistributeContext(
      three,
      { id: 'new', allocatedKrw: 500 },
      5000,
      new Map([
        ['c1', 1000],
        ['c2', 1500]
      ])
    )
    expect(ctx.availablePool).toEqual([
      { id: 'c2', name: 'B', allocatedKrw: 2000, maxDeduction: 500 },
      { id: 'c3', name: 'C', allocatedKrw: 2000, maxDeduction: 2000 }
    ])
  })
})

// ---------- effectiveKrwForSnapshot ----------

describe('effectiveKrwForSnapshot', () => {
  const krwSnap = (
    overrides: Partial<import('../../types').OpsBudgetInclusionSnapshot> = {}
  ): import('../../types').OpsBudgetInclusionSnapshot => ({
    amount: 5000,
    amountUsd: 0,
    currency: 'KRW',
    budgetCode: 5862,
    description: '',
    payee: '',
    date: '',
    session: '',
    requestStatus: 'approved',
    ...overrides
  })
  const usdSnap = (
    overrides: Partial<import('../../types').OpsBudgetInclusionSnapshot> = {}
  ): import('../../types').OpsBudgetInclusionSnapshot => ({
    amount: 0,
    amountUsd: 100,
    currency: 'USD',
    budgetCode: 5862,
    description: '',
    payee: '',
    date: '',
    session: '',
    requestStatus: 'approved',
    ...overrides
  })

  it('KRW snapshot returns amount as-is', () => {
    expect(effectiveKrwForSnapshot(krwSnap(), 1300)).toBe(5000)
  })

  it('USD snapshot multiplies by rate', () => {
    expect(effectiveKrwForSnapshot(usdSnap(), 1300)).toBe(130_000)
  })

  it('USD snapshot returns 0 when rate is 0', () => {
    expect(effectiveKrwForSnapshot(usdSnap(), 0)).toBe(0)
  })

  it('USD snapshot rounds to nearest KRW', () => {
    expect(effectiveKrwForSnapshot(usdSnap({ amountUsd: 100.5 }), 1300.7)).toBe(
      Math.round(100.5 * 1300.7)
    )
  })

  it('treats missing currency as KRW', () => {
    const snap = {
      ...krwSnap(),
      currency: undefined
    } as unknown as import('../../types').OpsBudgetInclusionSnapshot
    expect(effectiveKrwForSnapshot(snap, 1300)).toBe(5000)
  })
})

// ---------- computeCategoryTotals with usdToKrwRate ----------

describe('computeCategoryTotals with usdToKrwRate', () => {
  it('includes USD converted KRW in includedKrw and grand totals', () => {
    const cats: OpsBudgetCategory[] = [
      { id: 'c1', name: 'A', budgetCode: 5862, allocatedKrw: 200_000, sortIndex: 0 }
    ]
    const incs: OpsBudgetInclusion[] = [
      baseInclusion({ snapshot: { ...baseInclusion().snapshot, amount: 50_000 } }),
      baseInclusion({
        id: 'r1__1',
        itemIndex: 1,
        snapshot: { ...baseInclusion().snapshot, amount: 0, amountUsd: 100, currency: 'USD' }
      })
    ]
    const t = computeCategoryTotals(cats, incs, 1300)
    expect(t.byCategory.c1.includedKrw).toBe(50_000 + 130_000)
    expect(t.byCategory.c1.includedUsd).toBe(100)
    expect(t.grandTotalKrw).toBe(180_000)
  })

  it('rate=0 keeps current behavior (USD excluded from KRW total)', () => {
    const cats: OpsBudgetCategory[] = [
      { id: 'c1', name: 'A', budgetCode: 5862, allocatedKrw: 100_000, sortIndex: 0 }
    ]
    const incs: OpsBudgetInclusion[] = [
      baseInclusion({
        snapshot: { ...baseInclusion().snapshot, amount: 0, amountUsd: 50, currency: 'USD' }
      })
    ]
    expect(computeCategoryTotals(cats, incs, 0).byCategory.c1.includedKrw).toBe(0)
  })

  it('remainingKrw and usageRatio reflect USD-converted KRW', () => {
    const cats: OpsBudgetCategory[] = [
      { id: 'c1', name: 'A', budgetCode: 5862, allocatedKrw: 200_000, sortIndex: 0 }
    ]
    const incs: OpsBudgetInclusion[] = [
      baseInclusion({
        snapshot: { ...baseInclusion().snapshot, amount: 0, amountUsd: 100, currency: 'USD' }
      })
    ]
    const t = computeCategoryTotals(cats, incs, 1000)
    expect(t.byCategory.c1.remainingKrw).toBe(100_000)
    expect(t.byCategory.c1.usageRatio).toBe(0.5)
  })
})

describe('checkRedistribution', () => {
  const cats: OpsBudgetCategory[] = [
    { id: 'c1', name: 'A', budgetCode: 5862, allocatedKrw: 1000, sortIndex: 0 },
    { id: 'c2', name: 'B', budgetCode: 5110, allocatedKrw: 2000, sortIndex: 1 }
  ]
  const none = new Map<string, number>()

  it('is ok when the draft fits within the total', () => {
    expect(checkRedistribution(cats, { id: 'new', allocatedKrw: 500 }, 5000, none)).toEqual({
      kind: 'ok'
    })
  })

  it('needs redistribution when other categories can cover the deficit', () => {
    const result = checkRedistribution(cats, { id: 'new', allocatedKrw: 3000 }, 5000, none)
    expect(result.kind).toBe('needed')
    if (result.kind === 'needed') expect(result.context.deficit).toBe(1000)
  })

  it('reports insufficient capacity when the pool is too small', () => {
    expect(checkRedistribution(cats, { id: 'new', allocatedKrw: 9000 }, 5000, none)).toEqual({
      kind: 'insufficient',
      deficit: 7000,
      available: 3000
    })
  })

  it('only counts unspent budget toward capacity', () => {
    const included = new Map([
      ['c1', 1000],
      ['c2', 1800]
    ])
    expect(checkRedistribution(cats, { id: 'new', allocatedKrw: 500 }, 3000, included)).toEqual({
      kind: 'insufficient',
      deficit: 500,
      available: 200
    })
  })

  it('reports no others when the draft is the only category', () => {
    expect(checkRedistribution([cats[0]], { id: 'c1', allocatedKrw: 9000 }, 5000, none)).toEqual({
      kind: 'noOthers'
    })
  })
})

describe('checkTotalReduction', () => {
  const cats: OpsBudgetCategory[] = [
    { id: 'c1', name: 'A', budgetCode: 5862, allocatedKrw: 1000, sortIndex: 0 },
    { id: 'c2', name: 'B', budgetCode: 5110, allocatedKrw: 2000, sortIndex: 1 }
  ]
  const included = new Map([
    ['c1', 900],
    ['c2', 500]
  ])

  it('is ok when the new total still covers every allocation', () => {
    expect(checkTotalReduction(cats, 3000, included)).toEqual({ kind: 'ok' })
  })

  it('takes the deficit only from unspent budget', () => {
    const result = checkTotalReduction(cats, 2000, included)
    expect(result).toEqual({
      kind: 'needed',
      context: {
        deficit: 1000,
        newSum: 3000,
        totalKrw: 2000,
        availablePool: [
          { id: 'c1', name: 'A', allocatedKrw: 1000, maxDeduction: 100 },
          { id: 'c2', name: 'B', allocatedKrw: 2000, maxDeduction: 1500 }
        ]
      }
    })
  })

  it('blocks a total below the included spend', () => {
    expect(checkTotalReduction(cats, 1399, included)).toEqual({
      kind: 'belowIncluded',
      includedKrw: 1400
    })
  })
})

describe('effectiveTotalKrw', () => {
  const cats: OpsBudgetCategory[] = [
    { id: 'c1', name: 'A', budgetCode: 5862, allocatedKrw: 1000, sortIndex: 0 },
    { id: 'c2', name: 'B', budgetCode: 5110, allocatedKrw: 2000, sortIndex: 1 }
  ]
  it('uses the explicit total when set', () => {
    expect(effectiveTotalKrw(5000, cats)).toBe(5000)
  })
  it('falls back to the allocation sum when no total is set', () => {
    expect(effectiveTotalKrw(0, cats)).toBe(3000)
  })
})

describe('sortCategories', () => {
  it('orders by sortIndex without mutating the input', () => {
    const input: OpsBudgetCategory[] = [
      { id: 'b', name: 'B', budgetCode: 5110, allocatedKrw: 0, sortIndex: 1 },
      { id: 'a', name: 'A', budgetCode: 5862, allocatedKrw: 0, sortIndex: 0 }
    ]
    expect(sortCategories(input).map((c) => c.id)).toEqual(['a', 'b'])
    expect(input[0].id).toBe('b')
  })
  it('handles a missing list', () => {
    expect(sortCategories(undefined)).toEqual([])
  })
})
