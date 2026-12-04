export interface BudgetUsage {
  /** KRW, USD converted at the project rate. */
  usedAmount: number
  percent: number
  warningThreshold: number
  exceeded: boolean
  warning: boolean
}

export const DEFAULT_BUDGET_WARNING_THRESHOLD = 85

/**
 * Budget usage as shown in the warning banner. USD spending is converted with the
 * project rate, matching the dashboard; with no rate (0) USD contributes nothing.
 * Returns null when the project has no total budget to compare against.
 */
export function computeBudgetUsage(params: {
  usedKrw: number
  usedUsd: number
  usdToKrwRate: number
  totalBudget: number
  warningThreshold?: number
}): BudgetUsage | null {
  const { usedKrw, usedUsd, usdToKrwRate, totalBudget } = params
  if (totalBudget <= 0) return null

  const usedAmount = usedKrw + (usdToKrwRate > 0 ? Math.round(usedUsd * usdToKrwRate) : 0)
  const percent = Math.round((usedAmount / totalBudget) * 100)
  const warningThreshold = params.warningThreshold ?? DEFAULT_BUDGET_WARNING_THRESHOLD

  return {
    usedAmount,
    percent,
    warningThreshold,
    exceeded: percent >= 100,
    warning: percent >= warningThreshold
  }
}
