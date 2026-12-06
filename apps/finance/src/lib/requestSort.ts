import type { PaymentRequest, RequestStatus } from '../types'
import { toBudgetKrw } from './budgetUsage'

export type RequestSortKey = 'date' | 'payee' | 'totalAmount' | 'status'
export type SortDir = 'asc' | 'desc'

type Sortable = Pick<
  PaymentRequest,
  'date' | 'payee' | 'status' | 'totalAmount' | 'totalAmountUsd' | 'createdAt'
>

const STATUS_RANK: Record<RequestStatus, number> = {
  pending: 0,
  reviewed: 1,
  approved: 2,
  settled: 3,
  rejected: 4,
  force_rejected: 4,
  cancelled: 5
}

export function createdAtMs(d: unknown): number {
  if (d instanceof Date) return d.getTime()
  if (d && typeof d === 'object' && 'toDate' in d)
    return (d as { toDate: () => Date }).toDate().getTime()
  return 0
}

/** USD-only with no rate: no KRW equivalent to rank it by. */
const unconvertible = (r: Sortable, usdRate: number) =>
  !r.totalAmount && (r.totalAmountUsd ?? 0) > 0 && usdRate <= 0

/**
 * Status follows the workflow, amount ranks by KRW equivalent with unconvertible USD-only rows
 * last either way; date and payee break ties by createdAt in the same direction, the rest newest first.
 */
export function compareRequests(
  key: RequestSortKey,
  dir: SortDir,
  usdRate: number
): (a: Sortable, b: Sortable) => number {
  const sign = dir === 'asc' ? 1 : -1
  const newestFirst = (a: Sortable, b: Sortable) =>
    createdAtMs(b.createdAt) - createdAtMs(a.createdAt)
  const byField = (field: 'date' | 'payee') => (a: Sortable, b: Sortable) =>
    sign *
    (a[field] < b[field]
      ? -1
      : a[field] > b[field]
        ? 1
        : createdAtMs(a.createdAt) - createdAtMs(b.createdAt))
  switch (key) {
    case 'date':
    case 'payee':
      return byField(key)
    case 'status':
      return (a, b) => sign * (STATUS_RANK[a.status] - STATUS_RANK[b.status]) || newestFirst(a, b)
    case 'totalAmount':
      return (a, b) => {
        const ua = unconvertible(a, usdRate)
        const ub = unconvertible(b, usdRate)
        if (ua !== ub) return ua ? 1 : -1
        const diff = ua
          ? (a.totalAmountUsd ?? 0) - (b.totalAmountUsd ?? 0)
          : toBudgetKrw(a.totalAmount, a.totalAmountUsd ?? 0, usdRate) -
            toBudgetKrw(b.totalAmount, b.totalAmountUsd ?? 0, usdRate)
        return sign * diff || newestFirst(a, b)
      }
  }
}
