import type { AnnotatedOperationsItem } from '../../hooks/queries/useOpsBudget'
import type { OpsBudgetCategory } from '../../types'
import {
  effectiveKrwForSnapshot,
  inclusionId,
  poolCapacity,
  unspentPool,
  type RedistributePoolEntry
} from './opsBudgetSelectors'

export type PickerSortKey = 'date' | 'amount' | 'submitter' | 'code'
export type SortDirection = 'asc' | 'desc'

export interface ResolvedPair {
  item: AnnotatedOperationsItem
  categoryId: string
}

export interface CategoryOverflow {
  categoryId: string
  categoryName: string
  overflow: number
  pool: RedistributePoolEntry[]
}

export type OverflowCheck =
  | { kind: 'ok' }
  | { kind: 'blocked'; categoryName: string; overflow: number; available: number }
  | { kind: 'overflow'; overflows: CategoryOverflow[] }

export function pickerItemId(it: AnnotatedOperationsItem): string {
  return inclusionId(it.requestId, it.itemIndex)
}

export function submitterLabel(it: AnnotatedOperationsItem): string {
  return it.snapshot.submitterName || it.snapshot.payee
}

function nativeAmount(it: AnnotatedOperationsItem): number {
  return it.snapshot.currency === 'USD' ? it.snapshot.amountUsd : it.snapshot.amount
}

export function compareItems(
  a: AnnotatedOperationsItem,
  b: AnnotatedOperationsItem,
  key: PickerSortKey,
  dir: SortDirection
): number {
  let cmp = 0
  switch (key) {
    case 'date':
      cmp = a.snapshot.date.localeCompare(b.snapshot.date)
      break
    case 'amount':
      cmp = nativeAmount(a) - nativeAmount(b)
      break
    case 'submitter':
      cmp = submitterLabel(a).localeCompare(submitterLabel(b))
      break
    case 'code':
      cmp = a.snapshot.budgetCode - b.snapshot.budgetCode
      break
  }
  return dir === 'asc' ? cmp : -cmp
}

export const ALL_SESSIONS = '__all__'

export function filterPickerItems(
  items: AnnotatedOperationsItem[],
  search: string,
  session: string
): AnnotatedOperationsItem[] {
  const q = search.trim().toLowerCase()
  return items.filter((it) => {
    if (session !== ALL_SESSIONS && it.snapshot.session !== session) return false
    if (!q) return true
    return (
      (it.snapshot.submitterName || '').toLowerCase().includes(q) ||
      it.snapshot.payee.toLowerCase().includes(q) ||
      it.snapshot.description.toLowerCase().includes(q) ||
      it.snapshot.session.toLowerCase().includes(q) ||
      it.requestId.toLowerCase().includes(q)
    )
  })
}

/** Splits items by how many categories share their budget code: 1 → resolved, many → ask, 0 → create. */
export function partitionByCategoryMatch(
  items: AnnotatedOperationsItem[],
  categories: OpsBudgetCategory[]
) {
  const resolved: ResolvedPair[] = []
  const ambiguous: AnnotatedOperationsItem[] = []
  const uncategorized: AnnotatedOperationsItem[] = []
  for (const it of items) {
    const matches = categories.filter((c) => c.budgetCode === it.snapshot.budgetCode)
    if (matches.length === 0) uncategorized.push(it)
    else if (matches.length === 1) resolved.push({ item: it, categoryId: matches[0].id })
    else ambiguous.push(it)
  }
  return { resolved, ambiguous, uncategorized }
}

export function groupItemsByCode(
  items: AnnotatedOperationsItem[]
): Map<number, AnnotatedOperationsItem[]> {
  const byCode = new Map<number, AnnotatedOperationsItem[]>()
  for (const it of items) {
    const list = byCode.get(it.snapshot.budgetCode) ?? []
    list.push(it)
    byCode.set(it.snapshot.budgetCode, list)
  }
  return byCode
}

export function includedKrwByCategory(
  inclusions: ReadonlyArray<{
    categoryId: string
    snapshot: AnnotatedOperationsItem['snapshot']
    stale?: boolean
  }>,
  usdToKrwRate: number
): Map<string, number> {
  const m = new Map<string, number>()
  for (const inc of inclusions) {
    if (inc.stale) continue
    const eff = effectiveKrwForSnapshot(inc.snapshot, usdToKrwRate)
    m.set(inc.categoryId, (m.get(inc.categoryId) ?? 0) + eff)
  }
  return m
}

/** Included spend once `pairs` are added; items with no KRW weight add nothing. */
export function includedWithPairs(
  includedByCategory: ReadonlyMap<string, number>,
  pairs: ResolvedPair[],
  usdToKrwRate: number
): Map<string, number> {
  const m = new Map(includedByCategory)
  for (const { item, categoryId } of pairs) {
    const eff = effectiveKrwForSnapshot(item.snapshot, usdToKrwRate)
    if (eff > 0) m.set(categoryId, (m.get(categoryId) ?? 0) + eff)
  }
  return m
}

/**
 * Checks whether adding `pairs` would push any category past its allocation. Items
 * with no KRW weight (USD without a rate) never count toward the cap. Overflows can
 * only be covered from the unspent budget left after this batch; every overflow
 * draws on that one shared pool, so the batch is blocked unless it covers them all.
 */
export function checkCategoryOverflow(
  pairs: ResolvedPair[],
  categories: OpsBudgetCategory[],
  includedByCategory: Map<string, number>,
  usdToKrwRate: number
): OverflowCheck {
  const afterBatch = includedWithPairs(includedByCategory, pairs, usdToKrwRate)
  const receiving = new Set(
    pairs
      .filter(({ item }) => effectiveKrwForSnapshot(item.snapshot, usdToKrwRate) > 0)
      .map((p) => p.categoryId)
  )

  const overflowing = categories.filter(
    (c) => receiving.has(c.id) && (afterBatch.get(c.id) ?? 0) > c.allocatedKrw
  )
  if (overflowing.length === 0) return { kind: 'ok' }

  const pool = unspentPool(categories, afterBatch)
  const overflows = overflowing.map((c) => ({
    categoryId: c.id,
    categoryName: c.name,
    overflow: (afterBatch.get(c.id) ?? 0) - c.allocatedKrw,
    pool
  }))
  const total = overflows.reduce((s, o) => s + o.overflow, 0)
  const available = poolCapacity(pool)
  if (available < total) {
    return {
      kind: 'blocked',
      categoryName: overflows.map((o) => o.categoryName).join(', '),
      overflow: total,
      available
    }
  }
  return { kind: 'overflow', overflows }
}

/** Lowers each source's cap by what earlier overflow modals already took from it. */
export function remainingPool(
  pool: RedistributePoolEntry[],
  deductionsByOverflowCategory: Record<string, Record<string, number>>
): RedistributePoolEntry[] {
  const taken = new Map<string, number>()
  for (const deductions of Object.values(deductionsByOverflowCategory)) {
    for (const [sourceId, amount] of Object.entries(deductions)) {
      taken.set(sourceId, (taken.get(sourceId) ?? 0) + amount)
    }
  }
  return pool
    .map((p) => {
      const t = taken.get(p.id) ?? 0
      return { ...p, allocatedKrw: p.allocatedKrw - t, maxDeduction: p.maxDeduction - t }
    })
    .filter((p) => p.maxDeduction > 0)
}

/** `deductionsByOverflowCategory[overflowCatId][sourceCatId] = amount moved`. */
export function applyOverflowDeductions(
  categories: OpsBudgetCategory[],
  deductionsByOverflowCategory: Record<string, Record<string, number>>
): OpsBudgetCategory[] {
  const received = new Map<string, number>()
  const given = new Map<string, number>()
  for (const [overflowCatId, deductions] of Object.entries(deductionsByOverflowCategory)) {
    received.set(
      overflowCatId,
      Object.values(deductions).reduce((s, v) => s + v, 0)
    )
    for (const [sourceId, amount] of Object.entries(deductions)) {
      given.set(sourceId, (given.get(sourceId) ?? 0) + amount)
    }
  }
  return categories.map((c) => ({
    ...c,
    allocatedKrw: c.allocatedKrw + (received.get(c.id) ?? 0) - (given.get(c.id) ?? 0)
  }))
}
