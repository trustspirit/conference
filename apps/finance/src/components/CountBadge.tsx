import { Badge } from 'trust-ui-react'

export default function CountBadge({
  count,
  className = ''
}: {
  count?: number
  className?: string
}) {
  if (!count) return null
  return (
    <Badge variant="solid" color="danger" size="sm" className={`finance-count-badge ${className}`}>
      {count > 99 ? '99+' : count}
    </Badge>
  )
}
