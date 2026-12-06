import { describe, it, expect } from 'vitest'
import type { AnnotatedOperationsItem } from '../../hooks/queries/useOpsBudget'
import type { OpsBudgetCategory } from '../../types'
import {
  applyOverflowDeductions,
  checkCategoryOverflow,
  compareItems,
  filterPickerItems,
  groupItemsByCode,
  partitionByCategoryMatch,
  remainingPool,
  ALL_SESSIONS,
  includedWithPairs
} from './opsBudgetPickerModel'

const item = (
  requestId: string,
  overrides: Partial<AnnotatedOperationsItem['snapshot']> = {}
): AnnotatedOperationsItem => ({
  requestId,
  itemIndex: 0,
  snapshot: {
    amount: 1000,
    amountUsd: 0,
    currency: 'KRW',
    budgetCode: 5862,
    description: 'desc',
    payee: 'payee',
    submitterName: 'sub',
    date: '2026-05-01',
    session: 'S1',
    requestStatus: 'approved',
    ...overrides
  },
  source: { requestCreatedAt: new Date('2026-05-01'), requestStatus: 'approved' },
  assignedCategoryId: null
})

const cat = (id: string, budgetCode: number, allocatedKrw: number): OpsBudgetCategory => ({
  id,
  name: id.toUpperCase(),
  budgetCode,
  allocatedKrw,
  sortIndex: 0
})

describe('compareItems', () => {
  it('compares USD items by their USD amount', () => {
    const a = item('a', { currency: 'USD', amount: 0, amountUsd: 5 })
    const b = item('b', { amount: 3 })
    expect(compareItems(a, b, 'amount', 'asc')).toBeGreaterThan(0)
    expect(compareItems(a, b, 'amount', 'desc')).toBeLessThan(0)
  })
})

describe('filterPickerItems', () => {
  it('filters by session and free text', () => {
    const items = [item('r1', { session: 'S1' }), item('r2', { session: 'S2', description: 'MC' })]
    expect(filterPickerItems(items, '', 'S2').map((i) => i.requestId)).toEqual(['r2'])
    expect(filterPickerItems(items, 'mc', ALL_SESSIONS).map((i) => i.requestId)).toEqual(['r2'])
    expect(filterPickerItems(items, 'R1', ALL_SESSIONS).map((i) => i.requestId)).toEqual(['r1'])
  })
})

describe('partitionByCategoryMatch', () => {
  it('splits by number of categories sharing the budget code', () => {
    const cats = [cat('a', 5862, 0), cat('b', 5110, 0), cat('c', 5110, 0)]
    const out = partitionByCategoryMatch(
      [
        item('one', { budgetCode: 5862 }),
        item('two', { budgetCode: 5110 }),
        item('none', { budgetCode: 4500 })
      ],
      cats
    )
    expect(out.resolved).toEqual([
      { item: expect.objectContaining({ requestId: 'one' }), categoryId: 'a' }
    ])
    expect(out.ambiguous.map((i) => i.requestId)).toEqual(['two'])
    expect(out.uncategorized.map((i) => i.requestId)).toEqual(['none'])
  })
})

describe('groupItemsByCode', () => {
  it('groups preserving order', () => {
    const grouped = groupItemsByCode([
      item('a', { budgetCode: 1 }),
      item('b', { budgetCode: 2 }),
      item('c', { budgetCode: 1 })
    ])
    expect([...grouped.keys()]).toEqual([1, 2])
    expect(grouped.get(1)?.map((i) => i.requestId)).toEqual(['a', 'c'])
  })
})

describe('includedWithPairs', () => {
  it('adds pending items to what is already included, skipping USD without a rate', () => {
    const pairs = [
      { item: item('r1', { amount: 300 }), categoryId: 'a' },
      { item: item('r2', { currency: 'USD', amount: 0, amountUsd: 50 }), categoryId: 'b' }
    ]
    expect(includedWithPairs(new Map([['a', 100]]), pairs, 0)).toEqual(new Map([['a', 400]]))
  })
})

describe('checkCategoryOverflow', () => {
  const cats = [cat('a', 5862, 1000), cat('b', 5110, 2000)]

  it('is ok when every category stays within its allocation', () => {
    const pairs = [{ item: item('r', { amount: 1000 }), categoryId: 'a' }]
    expect(checkCategoryOverflow(pairs, cats, new Map(), 0)).toEqual({ kind: 'ok' })
  })

  it('ignores USD items when no rate is set', () => {
    const pairs = [
      { item: item('r', { currency: 'USD', amount: 0, amountUsd: 999999 }), categoryId: 'a' }
    ]
    expect(checkCategoryOverflow(pairs, cats, new Map(), 0)).toEqual({ kind: 'ok' })
  })

  it('reports the overflow and a pool limited to unspent budget', () => {
    const pairs = [{ item: item('r', { amount: 1500 }), categoryId: 'a' }]
    const result = checkCategoryOverflow(pairs, cats, new Map([['b', 1200]]), 0)
    expect(result).toEqual({
      kind: 'overflow',
      overflows: [
        {
          categoryId: 'a',
          categoryName: 'A',
          overflow: 500,
          pool: [{ id: 'b', name: 'B', allocatedKrw: 2000, maxDeduction: 800 }]
        }
      ]
    })
  })

  it('blocks when the other categories cannot cover the overflow', () => {
    const pairs = [{ item: item('r', { amount: 5000 }), categoryId: 'a' }]
    expect(checkCategoryOverflow(pairs, cats, new Map(), 0)).toEqual({
      kind: 'blocked',
      categoryName: 'A',
      overflow: 4000,
      available: 2000
    })
  })

  it('does not offer budget a non-overflowing category receives in the same batch', () => {
    const pairs = [
      { item: item('r1', { amount: 1500 }), categoryId: 'a' },
      { item: item('r2', { amount: 1800 }), categoryId: 'b' }
    ]
    expect(checkCategoryOverflow(pairs, cats, new Map(), 0)).toEqual({
      kind: 'blocked',
      categoryName: 'A',
      overflow: 500,
      available: 200
    })
  })

  it('checks the combined overflow of several categories against one shared pool', () => {
    const three = [cat('a', 1, 1000), cat('b', 2, 1000), cat('c', 3, 1000)]
    const pairs = [
      { item: item('r1', { amount: 1500 }), categoryId: 'a' },
      { item: item('r2', { amount: 1500 }), categoryId: 'b' }
    ]
    expect(checkCategoryOverflow(pairs, three, new Map([['c', 100]]), 0)).toEqual({
      kind: 'blocked',
      categoryName: 'A, B',
      overflow: 1000,
      available: 900
    })
    const ok = checkCategoryOverflow(pairs, three, new Map(), 0)
    expect(ok.kind).toBe('overflow')
    if (ok.kind === 'overflow') {
      expect(ok.overflows.map((o) => o.overflow)).toEqual([500, 500])
      expect(ok.overflows[1].pool).toEqual([
        { id: 'c', name: 'C', allocatedKrw: 1000, maxDeduction: 1000 }
      ])
    }
  })
})

describe('remainingPool', () => {
  it('lowers caps by earlier deductions and drops exhausted sources', () => {
    const pool = [
      { id: 'b', name: 'B', allocatedKrw: 2000, maxDeduction: 500 },
      { id: 'c', name: 'C', allocatedKrw: 1000, maxDeduction: 1000 }
    ]
    expect(remainingPool(pool, { a: { b: 500, c: 300 } })).toEqual([
      { id: 'c', name: 'C', allocatedKrw: 700, maxDeduction: 700 }
    ])
  })
})

describe('applyOverflowDeductions', () => {
  it('moves the deducted amounts into the overflowing category', () => {
    const cats = [cat('a', 1, 1000), cat('b', 2, 2000), cat('c', 3, 3000)]
    const next = applyOverflowDeductions(cats, { a: { b: 300, c: 200 } })
    expect(next.map((c) => c.allocatedKrw)).toEqual([1500, 1700, 2800])
  })
})
