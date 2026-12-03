import type { Committee, Settlement } from '../../types'
import { formatFirestoreDate } from '../../lib/utils'

export interface BatchGroup {
  batchId: string
  /** The report page loads the whole batch from any one of its docs. */
  firstId: string
  payees: string[]
  committees: Committee[]
  totalAmount: number
  totalAmountUsd: number
  totalRequests: number
  date: string
  isCorporateCard: boolean
}

/**
 * Group list docs into report rows. Pages may overlap on a batch (the trailing
 * batch of a page is completed eagerly), so docs are de-duplicated by id, and a
 * request settled in two currency docs is counted once.
 */
export function groupByBatch(settlements: Settlement[]): BatchGroup[] {
  const seenDocIds = new Set<string>()
  const requestIdsByBatch = new Map<string, Set<string>>()
  const groups = new Map<string, BatchGroup>()

  for (const s of settlements) {
    if (seenDocIds.has(s.id)) continue
    seenDocIds.add(s.id)

    const key = s.batchId || s.id
    const requestIds = requestIdsByBatch.get(key) ?? new Set<string>()
    requestIdsByBatch.set(key, requestIds)
    for (const id of s.requestIds) requestIds.add(id)

    const group = groups.get(key)
    if (!group) {
      groups.set(key, {
        batchId: key,
        firstId: s.id,
        payees: [s.payee],
        committees: [s.committee],
        totalAmount: s.totalAmount,
        totalAmountUsd: s.totalAmountUsd || 0,
        totalRequests: requestIds.size,
        date: formatFirestoreDate(s.createdAt),
        isCorporateCard: !!s.isCorporateCard
      })
      continue
    }
    if (!group.payees.includes(s.payee)) group.payees.push(s.payee)
    if (!group.committees.includes(s.committee)) group.committees.push(s.committee)
    group.totalAmount += s.totalAmount
    group.totalAmountUsd += s.totalAmountUsd || 0
    group.totalRequests = requestIds.size
    group.isCorporateCard ||= !!s.isCorporateCard
  }
  return [...groups.values()]
}
