export default function CategorySwatch({
  color,
  className = ''
}: {
  color: string
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-sm ${className}`}
      style={{ backgroundColor: color }}
    />
  )
}
