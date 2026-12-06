import type { RequestStatus } from '../types'

// The one budget rule (mirrored in functions/src/lib/projectSummary.ts):
// spent = approved + settled, in progress = pending + reviewed, the rest is not spending.
export const SPENT_STATUSES = ['approved', 'settled'] as const satisfies readonly RequestStatus[]
export const IN_PROGRESS_STATUSES = [
  'pending',
  'reviewed'
] as const satisfies readonly RequestStatus[]
export const BUDGET_STATUSES: readonly RequestStatus[] = [
  ...IN_PROGRESS_STATUSES,
  ...SPENT_STATUSES
]

export type BudgetBucket = 'spent' | 'inProgress'

export function budgetBucket(status: RequestStatus): BudgetBucket | null {
  if ((SPENT_STATUSES as readonly RequestStatus[]).includes(status)) return 'spent'
  if ((IN_PROGRESS_STATUSES as readonly RequestStatus[]).includes(status)) return 'inProgress'
  return null
}

/**
 * USD converted at the project rate; with no rate (0) USD contributes nothing.
 * Not rounded: sums stay exact and every view rounds once when it formats the amount.
 */
export function toBudgetKrw(krw: number, usd: number, usdToKrwRate: number): number {
  return krw + (usdToKrwRate > 0 ? usd * usdToKrwRate : 0)
}

export const DEFAULT_BUDGET_WARNING_THRESHOLD = 85

export interface BudgetUsage {
  spentAmount: number
  inProgressAmount: number
  /** Spent share of the budget. */
  percent: number
  /** Spent + in-progress share; what the warning judges. */
  committedPercent: number
  warningThreshold: number
  exceeded: boolean
  warning: boolean
}

interface Sums {
  krw: number
  usd: number
}

/** Returns null when the project has no total budget to compare against. */
export function computeBudgetUsage(params: {
  spent: Sums
  inProgress: Sums
  usdToKrwRate: number
  totalBudget: number
  warningThreshold?: number
}): BudgetUsage | null {
  const { spent, inProgress, usdToKrwRate, totalBudget } = params
  if (totalBudget <= 0) return null

  const spentAmount = toBudgetKrw(spent.krw, spent.usd, usdToKrwRate)
  const inProgressAmount = toBudgetKrw(inProgress.krw, inProgress.usd, usdToKrwRate)
  const committedPercent = Math.round(((spentAmount + inProgressAmount) / totalBudget) * 100)
  const warningThreshold = params.warningThreshold ?? DEFAULT_BUDGET_WARNING_THRESHOLD

  return {
    spentAmount,
    inProgressAmount,
    percent: Math.round((spentAmount / totalBudget) * 100),
    committedPercent,
    warningThreshold,
    exceeded: spentAmount + inProgressAmount > totalBudget,
    warning: (spentAmount + inProgressAmount) * 100 >= warningThreshold * totalBudget
  }
}
