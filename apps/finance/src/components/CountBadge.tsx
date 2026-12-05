import { Badge } from 'trust-ui-react'
import { cn } from '../lib/cn'

/** `floating` pins it to the corner of its positioned parent, so appearing moves nothing. */
export default function CountBadge({
  count,
  floating = false,
  className
}: {
  count?: number
  floating?: boolean
  className?: string
}) {
  if (!count) return null
  return (
    <Badge
      variant="solid"
      color="danger"
      size="sm"
      className={cn('finance-count-badge', floating && 'finance-count-badge--floating', className)}
    >
      {count > 99 ? '99+' : count}
    </Badge>
  )
}
