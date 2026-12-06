import { firestoreToDate } from '../../lib/utils'
import { toBudgetKrw } from '../../lib/budgetUsage'
import type {
  OpsBudgetCategory,
  OpsBudgetInclusion,
  OpsBudgetInclusionSnapshot,
  PaymentRequest,
  Project,
  RequestStatus
} from '../../types'

export function resolveUsdToKrwRate(project: Project | undefined | null): number {
  return project?.usdToKrwRate ?? 0
}

export interface CategoryTotals {
  includedKrw: number
  includedUsd: number
  remainingKrw: number
  usageRatio: number
}

export interface OpsBudgetTotals {
  byCategory: Record<string, CategoryTotals>
  grandAllocatedKrw: number
  grandTotalKrw: number
  grandTotalUsd: number
  grandRemainingKrw: number
}

const INCLUDABLE_STATUSES: ReadonlySet<RequestStatus> = new Set(['approved', 'settled'])

const PALETTE = [
  '#002c5f',
  '#007fa8',
  '#9a6b00',
  '#a43f3f',
  '#4d7c5a',
  '#5b7083',
  '#b07d4f',
  '#2f6f73',
  '#7a4e6e',
  '#7d8235'
]

export function paletteColor(index: number): string {
  const i = ((index % PALETTE.length) + PALETTE.length) % PALETTE.length
  return PALETTE[i]
}

export function categoryColor(category: Pick<OpsBudgetCategory, 'color' | 'sortIndex'>): string {
  return category.color ?? paletteColor(category.sortIndex)
}

export function sortCategories(categories: OpsBudgetCategory[] | undefined): OpsBudgetCategory[] {
  return [...(categories ?? [])].sort((a, b) => a.sortIndex - b.sortIndex)
}

export function newCategoryId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ?? `cat_${Date.now()}_${Math.random().toString(36).slice(2)}`
  )
}

export function inclusionId(requestId: string, itemIndex: number): string {
  return `${requestId}__${itemIndex}`
}

export function itemSnapshot(
  req: PaymentRequest,
  itemIndex: number
): OpsBudgetInclusionSnapshot | null {
  const it = req.items[itemIndex]
  if (!it) return null
  const currency = it.currency ?? 'KRW'
  return {
    amount: currency === 'USD' ? 0 : it.amount,
    amountUsd: currency === 'USD' ? it.amount : 0,
    currency,
    budgetCode: it.budgetCode,
    budgetDescKey: it.budgetDescKey,
    description: it.description,
    payee: req.payee,
    submitterName: req.requestedBy?.name ?? '',
    date: req.date,
    session: req.session,
    requestStatus: req.status
  }
}

/**
 * Amounts and status come from the live request; an inclusion whose request is no longer
 * approved/settled (force-rejected, rolled back, deleted), or whose item index now points at a
 * different item after a split, keeps its stored snapshot for display and is marked stale,
 * which drops it from every total.
 */
export function withLiveRequests(
  inclusions: OpsBudgetInclusion[],
  countedRequests: PaymentRequest[]
): OpsBudgetInclusion[] {
  const byId = new Map(countedRequests.map((r) => [r.id, r]))
  return inclusions.map((inc) => {
    const req = byId.get(inc.requestId)
    const live =
      req && INCLUDABLE_STATUSES.has(req.status) ? itemSnapshot(req, inc.itemIndex) : null
    const sameItem =
      live &&
      live.budgetCode === inc.snapshot.budgetCode &&
      (live.currency ?? 'KRW') === (inc.snapshot.currency ?? 'KRW')
    return sameItem ? { ...inc, snapshot: live } : { ...inc, stale: true }
  })
}

export function effectiveKrwForSnapshot(
  snapshot: OpsBudgetInclusionSnapshot,
  usdToKrwRate: number
): number {
  if ((snapshot.currency ?? 'KRW') === 'USD') {
    // Whole won: allocations are redistributed from these, and allocations stay integers.
    return Math.round(toBudgetKrw(0, snapshot.amountUsd, usdToKrwRate))
  }
  return snapshot.amount
}

export function computeCategoryTotals(
  categories: OpsBudgetCategory[],
  inclusions: OpsBudgetInclusion[],
  usdToKrwRate: number = 0
): OpsBudgetTotals {
  const byCategory: Record<string, CategoryTotals> = {}
  for (const c of categories) {
    byCategory[c.id] = {
      includedKrw: 0,
      includedUsd: 0,
      remainingKrw: c.allocatedKrw,
      usageRatio: 0
    }
  }

  for (const inc of inclusions) {
    const t = byCategory[inc.categoryId]
    if (!t || inc.stale) continue
    const s = inc.snapshot
    const currency = s.currency ?? 'KRW'
    if (currency === 'USD') {
      t.includedUsd += s.amountUsd
      t.includedKrw += effectiveKrwForSnapshot(s, usdToKrwRate)
    } else {
      t.includedKrw += s.amount
    }
  }

  for (const c of categories) {
    const t = byCategory[c.id]
    t.remainingKrw = c.allocatedKrw - t.includedKrw
    t.usageRatio = c.allocatedKrw > 0 ? t.includedKrw / c.allocatedKrw : 0
  }

  const grandAllocatedKrw = categories.reduce((s, c) => s + c.allocatedKrw, 0)
  const grandTotalKrw = Object.values(byCategory).reduce((s, t) => s + t.includedKrw, 0)
  const grandTotalUsd = Object.values(byCategory).reduce((s, t) => s + t.includedUsd, 0)

  return {
    byCategory,
    grandAllocatedKrw,
    grandTotalKrw,
    grandTotalUsd,
    grandRemainingKrw: grandAllocatedKrw - grandTotalKrw
  }
}

export interface RedistributePoolEntry {
  id: string
  name: string
  allocatedKrw: number
  /** Unspent budget: allocation minus what is already included. */
  maxDeduction: number
}

export interface RedistributeContext {
  deficit: number
  newSum: number
  totalKrw: number
  availablePool: RedistributePoolEntry[]
}

/** Categories that still have unspent budget to give, capped at that unspent amount. */
export function unspentPool(
  categories: OpsBudgetCategory[],
  includedByCategory: ReadonlyMap<string, number>
): RedistributePoolEntry[] {
  return categories
    .map((c) => ({
      id: c.id,
      name: c.name,
      allocatedKrw: c.allocatedKrw,
      maxDeduction: Math.max(0, c.allocatedKrw - (includedByCategory.get(c.id) ?? 0))
    }))
    .filter((p) => p.maxDeduction > 0)
}

export function poolCapacity(pool: RedistributePoolEntry[]): number {
  return pool.reduce((s, p) => s + p.maxDeduction, 0)
}

/** Deficit and pool of other categories when a draft would exceed `totalKrw` (0/unset = no limit). */
export function computeRedistributeContext(
  currentCategories: OpsBudgetCategory[],
  draftCategory: { id: string; allocatedKrw: number },
  totalKrw: number,
  includedByCategory: ReadonlyMap<string, number>
): RedistributeContext {
  const others = currentCategories.filter((c) => c.id !== draftCategory.id)
  const otherSum = others.reduce((s, c) => s + c.allocatedKrw, 0)
  const newSum = otherSum + draftCategory.allocatedKrw
  const deficit = totalKrw > 0 ? newSum - totalKrw : 0
  return {
    deficit,
    newSum,
    totalKrw,
    availablePool: unspentPool(others, includedByCategory)
  }
}

/**
 * The cap a new/edited allocation is checked against. Without an explicit total,
 * the current allocation sum acts as the cap, so growing any category requires
 * taking budget from the others.
 */
export function effectiveTotalKrw(totalKrw: number, categories: OpsBudgetCategory[]): number {
  return totalKrw > 0 ? totalKrw : categories.reduce((s, c) => s + c.allocatedKrw, 0)
}

export type RedistributionCheck =
  | { kind: 'ok' }
  | { kind: 'noOthers' }
  | { kind: 'insufficient'; deficit: number; available: number }
  | { kind: 'needed'; context: RedistributeContext }

function checkContext(context: RedistributeContext): RedistributionCheck {
  if (context.deficit <= 0) return { kind: 'ok' }
  const available = poolCapacity(context.availablePool)
  if (available < context.deficit) {
    return { kind: 'insufficient', deficit: context.deficit, available }
  }
  return { kind: 'needed', context }
}

export function checkRedistribution(
  currentCategories: OpsBudgetCategory[],
  draftCategory: { id: string; allocatedKrw: number },
  totalKrw: number,
  includedByCategory: ReadonlyMap<string, number>
): RedistributionCheck {
  const context = computeRedistributeContext(
    currentCategories,
    draftCategory,
    totalKrw,
    includedByCategory
  )
  if (context.deficit > 0 && !currentCategories.some((c) => c.id !== draftCategory.id)) {
    return { kind: 'noOthers' }
  }
  return checkContext(context)
}

/** Lowering the ops total may only take unspent budget and never go below what is included. */
export function checkTotalReduction(
  categories: OpsBudgetCategory[],
  newTotal: number,
  includedByCategory: ReadonlyMap<string, number>
): RedistributionCheck | { kind: 'belowIncluded'; includedKrw: number } {
  const includedKrw = categories.reduce((s, c) => s + (includedByCategory.get(c.id) ?? 0), 0)
  if (newTotal < includedKrw) return { kind: 'belowIncluded', includedKrw }
  const newSum = categories.reduce((s, c) => s + c.allocatedKrw, 0)
  return checkContext({
    deficit: newSum - newTotal,
    newSum,
    totalKrw: newTotal,
    availablePool: unspentPool(categories, includedByCategory)
  })
}

export interface IncludableItem {
  requestId: string
  itemIndex: number
  snapshot: OpsBudgetInclusionSnapshot
  source: {
    requestCreatedAt: Date | { toDate: () => Date }
    requestStatus: RequestStatus
  }
}

export function diffIncludableItems(
  requests: PaymentRequest[],
  existingInclusions: OpsBudgetInclusion[]
): IncludableItem[] {
  const takenIds = new Set(existingInclusions.map((i) => i.id))
  const out: IncludableItem[] = []
  for (const req of requests) {
    if (req.committee !== 'operations') continue
    if (!INCLUDABLE_STATUSES.has(req.status)) continue
    req.items.forEach((_, itemIndex) => {
      if (takenIds.has(inclusionId(req.id, itemIndex))) return
      out.push({
        requestId: req.id,
        itemIndex,
        snapshot: itemSnapshot(req, itemIndex)!,
        source: {
          requestCreatedAt: req.createdAt,
          requestStatus: req.status
        }
      })
    })
  }
  return out.sort((a, b) => {
    const dt =
      firestoreToDate(b.source.requestCreatedAt).getTime() -
      firestoreToDate(a.source.requestCreatedAt).getTime()
    if (dt !== 0) return dt
    const idCmp = a.requestId.localeCompare(b.requestId)
    if (idCmp !== 0) return idCmp
    return a.itemIndex - b.itemIndex
  })
}
