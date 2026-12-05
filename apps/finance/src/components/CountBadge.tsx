import { Badge } from 'trust-ui-react'
import { cn } from '../lib/cn'

/** `reserve` keeps a slot wide enough for "99+" even before the count arrives, so nothing moves or overlaps. */
export default function CountBadge({
  count,
  reserve = false,
  className
}: {
  count?: number
  reserve?: boolean
  className?: string
}) {
  const badge = count ? (
    <Badge variant="solid" color="danger" size="sm" className="finance-count-badge">
      {count > 99 ? '99+' : count}
    </Badge>
  ) : null
  if (!reserve) return badge && <span className={className}>{badge}</span>
  return <span className={cn('finance-count-slot', className)}>{badge}</span>
}
