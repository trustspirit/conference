import { toBudgetKrw } from '../../functions/src/shared/requestStatus'

export {
  BUDGET_STATUSES,
  IN_PROGRESS_STATUSES,
  SPENT_STATUSES,
  budgetBucket,
  toBudgetKrw
} from '../../functions/src/shared/requestStatus'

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

/** Spent + in-progress USD left out of every KRW figure because the project has no rate. */
export function excludedUsd(spent: Sums, inProgress: Sums, usdToKrwRate: number): number {
  return usdToKrwRate > 0 ? 0 : spent.usd + inProgress.usd
}
