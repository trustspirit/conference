import { firestoreToDate } from '../../lib/utils'
import type {
  OpsBudgetCategory,
  OpsBudgetInclusion,
  OpsBudgetInclusionSnapshot,
  PaymentRequest,
  Project,
  RequestStatus
} from '../../types'

/**
 * Resolve the active USD→KRW rate for a project.
 * Prefers project.usdToKrwRate (new location); falls back to legacy
 * project.opsBudget.usdToKrwRate for backward compat.
 */
export function resolveUsdToKrwRate(project: Project | undefined | null): number {
  return project?.usdToKrwRate ?? project?.opsBudget?.usdToKrwRate ?? 0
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

/**
 * Effective KRW amount for budget calculations.
 * - KRW items: snapshot.amount
 * - USD items: snapshot.amountUsd * usdToKrwRate (0 if rate is 0/undefined)
 */
export function effectiveKrwForSnapshot(
  snapshot: OpsBudgetInclusionSnapshot,
  usdToKrwRate: number
): number {
  if ((snapshot.currency ?? 'KRW') === 'USD') {
    return Math.round(snapshot.amountUsd * (usdToKrwRate > 0 ? usdToKrwRate : 0))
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
    if (!t) continue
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

export interface RedistributeContext {
  deficit: number
  newSum: number
  totalKrw: number
  availablePool: Array<{ id: string; name: string; allocatedKrw: number }>
}

/**
 * Computes whether adding/editing a category would exceed `totalKrw`, and if so,
 * returns the deficit and the pool of other categories to deduct from.
 *
 * - When `totalKrw` is 0 or not set: no constraint; deficit is always 0.
 * - The draft's id is filtered out from `availablePool`; this correctly handles
 *   both add (fresh UUID never matches) and edit (existing id excluded) cases.
 */
export function computeRedistributeContext(
  currentCategories: OpsBudgetCategory[],
  draftCategory: { id: string; allocatedKrw: number },
  totalKrw: number
): RedistributeContext {
  const others = currentCategories.filter((c) => c.id !== draftCategory.id)
  const otherSum = others.reduce((s, c) => s + c.allocatedKrw, 0)
  const newSum = otherSum + draftCategory.allocatedKrw
  const deficit = totalKrw > 0 ? newSum - totalKrw : 0
  return {
    deficit,
    newSum,
    totalKrw,
    availablePool: others.map((c) => ({ id: c.id, name: c.name, allocatedKrw: c.allocatedKrw }))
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

export function checkRedistribution(
  currentCategories: OpsBudgetCategory[],
  draftCategory: { id: string; allocatedKrw: number },
  totalKrw: number
): RedistributionCheck {
  const context = computeRedistributeContext(currentCategories, draftCategory, totalKrw)
  if (context.deficit <= 0) return { kind: 'ok' }
  if (context.availablePool.length === 0) return { kind: 'noOthers' }
  const available = context.availablePool.reduce((s, p) => s + p.allocatedKrw, 0)
  if (available < context.deficit) {
    return { kind: 'insufficient', deficit: context.deficit, available }
  }
  return { kind: 'needed', context }
}

/**
 * Computes the deficit and pool when reducing the total budget below the current sum.
 */
export function computeReduceTotalContext(
  currentCategories: OpsBudgetCategory[],
  newTotalKrw: number
): RedistributeContext {
  const currentSum = currentCategories.reduce((s, c) => s + c.allocatedKrw, 0)
  return {
    deficit: currentSum - newTotalKrw,
    newSum: currentSum,
    totalKrw: newTotalKrw,
    availablePool: currentCategories.map((c) => ({
      id: c.id,
      name: c.name,
      allocatedKrw: c.allocatedKrw
    }))
  }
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
    req.items.forEach((it, itemIndex) => {
      const id = inclusionId(req.id, itemIndex)
      if (takenIds.has(id)) return
      const currency = it.currency ?? 'KRW'
      out.push({
        requestId: req.id,
        itemIndex,
        snapshot: {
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
        },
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
