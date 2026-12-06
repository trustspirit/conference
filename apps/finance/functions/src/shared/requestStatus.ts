export const REQUEST_STATUSES = [
  'pending',
  'reviewed',
  'approved',
  'rejected',
  'settled',
  'cancelled',
  'force_rejected'
] as const
export type RequestStatus = (typeof REQUEST_STATUSES)[number]

export function isRequestStatus(value: unknown): value is RequestStatus {
  return typeof value === 'string' && (REQUEST_STATUSES as readonly string[]).includes(value)
}

/** Closed statuses the requester may resubmit from. */
export const RESUBMITTABLE_STATUSES: readonly RequestStatus[] = [
  'rejected',
  'cancelled',
  'force_rejected'
]

// The one budget rule: spent = approved + settled, in progress = pending + reviewed, the rest
// is not spending. A rejected request that was resubmitted lives on as the resubmission, so
// counting both would count the same spending twice.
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
