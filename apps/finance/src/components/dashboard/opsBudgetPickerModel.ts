import type { AnnotatedOperationsItem } from '../../hooks/queries/useOpsBudget'
import type { OpsBudgetCategory } from '../../types'
import { effectiveKrwForSnapshot, inclusionId } from './opsBudgetSelectors'

export type PickerSortKey = 'date' | 'amount' | 'submitter' | 'code'
export type SortDirection = 'asc' | 'desc'

export interface ResolvedPair {
  item: AnnotatedOperationsItem
  categoryId: string
}

export interface OverflowPoolEntry {
  id: string
  name: string
  allocatedKrw: number
  maxDeduction: number
}

export interface CategoryOverflow {
  categoryId: string
  categoryName: string
  overflow: number
  pool: OverflowPoolEntry[]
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

/**
 * Checks whether adding `pairs` would push any category past its allocation. Items
 * with no KRW weight (USD without a rate) never count toward the cap. An overflow
 * can only be covered from other categories' unspent budget; if that is too small
 * the whole batch is blocked.
 */
export function checkCategoryOverflow(
  pairs: ResolvedPair[],
  categories: OpsBudgetCategory[],
  includedByCategory: Map<string, number>,
  usdToKrwRate: number
): OverflowCheck {
  const incomingByCat = new Map<string, number>()
  for (const { item, categoryId } of pairs) {
    const eff = effectiveKrwForSnapshot(item.snapshot, usdToKrwRate)
    if (eff === 0) continue
    incomingByCat.set(categoryId, (incomingByCat.get(categoryId) ?? 0) + eff)
  }

  const overflows: CategoryOverflow[] = []
  for (const [categoryId, incoming] of incomingByCat.entries()) {
    const cat = categories.find((c) => c.id === categoryId)
    if (!cat) continue
    const newIncluded = (includedByCategory.get(categoryId) ?? 0) + incoming
    if (newIncluded <= cat.allocatedKrw) continue
    const overflow = newIncluded - cat.allocatedKrw
    const pool = categories
      .filter((c) => c.id !== categoryId)
      .map((c) => ({
        id: c.id,
        name: c.name,
        allocatedKrw: c.allocatedKrw,
        maxDeduction: Math.max(0, c.allocatedKrw - (includedByCategory.get(c.id) ?? 0))
      }))
      .filter((p) => p.maxDeduction > 0)
    const available = pool.reduce((s, p) => s + p.maxDeduction, 0)
    if (available < overflow) {
      return { kind: 'blocked', categoryName: cat.name, overflow, available }
    }
    overflows.push({ categoryId, categoryName: cat.name, overflow, pool })
  }
  return overflows.length === 0 ? { kind: 'ok' } : { kind: 'overflow', overflows }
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
