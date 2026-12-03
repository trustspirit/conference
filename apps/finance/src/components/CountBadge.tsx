export default function CountBadge({
  count,
  className = ''
}: {
  count?: number
  className?: string
}) {
  if (!count) return null
  return (
    <span className={`finance-count-badge ${className}`}>
      <span>{count > 99 ? '99+' : count}</span>
    </span>
  )
}
