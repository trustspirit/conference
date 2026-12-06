import { PROJECT_DELETION_GRACE_DAYS } from '../../functions/src/shared/limits'

export function getRemainingDeletionDays(deletedAt: unknown): number {
  if (!deletedAt) return 0
  const ts = deletedAt as { seconds?: number; toDate?: () => Date }
  const deletedDate = ts.toDate ? ts.toDate() : new Date((ts.seconds || 0) * 1000)
  const elapsed = Date.now() - deletedDate.getTime()
  return Math.max(0, PROJECT_DELETION_GRACE_DAYS - Math.floor(elapsed / (1000 * 60 * 60 * 24)))
}
