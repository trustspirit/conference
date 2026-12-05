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
