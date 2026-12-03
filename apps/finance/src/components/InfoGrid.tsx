interface InfoItem {
  label: string
  value: string | React.ReactNode
}

interface Props {
  items: InfoItem[]
  className?: string
}

export default function InfoGrid({ items, className = '' }: Props) {
  return (
    <div className={`grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 ${className}`}>
      {items.map((item, i) => (
        <div key={i} className="min-w-0 break-words text-finance-text">
          <span className="text-finance-muted">{item.label}:</span> {item.value}
        </div>
      ))}
    </div>
  )
}
