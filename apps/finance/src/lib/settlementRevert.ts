/**
 * Decide what to do with a request when reverting a settlement batch.
 *
 * Revert a request back to 'approved' only when it is still 'settled', its
 * settlementId points at one of the settlement docs being deleted in THIS batch,
 * and no settlement doc outside this batch still lists it. A legacy
 * mixed-currency request is settled by a KRW doc and a USD doc in two batches
 * while its settlementId only names one of them; returning it to 'approved'
 * while the sibling doc survives would let it be settled — and paid — again.
 */
export function revertRequestAction(
  status: string,
  settlementId: string | null | undefined,
  batchSettlementIds: string[],
  heldByOtherSettlement = false
): 'revert' | 'skip' {
  if (status !== 'settled') return 'skip'
  if (!settlementId || !batchSettlementIds.includes(settlementId)) return 'skip'
  if (heldByOtherSettlement) return 'skip'
  return 'revert'
}

/** requestId → a settlement doc outside the batch being reverted that still references it. */
export function requestIdsHeldElsewhere(
  settlements: { id: string; requestIds?: string[] }[],
  batchSettlementIds: string[]
): Map<string, string> {
  const batch = new Set(batchSettlementIds)
  const held = new Map<string, string>()
  for (const s of settlements) {
    if (batch.has(s.id)) continue
    for (const id of s.requestIds ?? []) if (!held.has(id)) held.set(id, s.id)
  }
  return held
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

export class SettlementRevertBlockedError extends Error {
  readonly blockingSettlementIds: string[]
  constructor(blockingSettlementIds: string[]) {
    super('settlement_revert_blocked')
    this.blockingSettlementIds = blockingSettlementIds
  }
}
