import { cn } from '../lib/cn'

interface InfoItem {
  label: string
  value: string | React.ReactNode
}

interface Props {
  items: InfoItem[]
  className?: string
}

export default function InfoGrid({ items, className }: Props) {
  return (
    <dl className={cn('grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-3', className)}>
      {items.map((item, i) => (
        <div key={i} className="min-w-0">
          <dt className="text-xs text-finance-muted">{item.label}</dt>
          <dd className="mt-0.5 break-words text-sm font-medium text-finance-text">
            {item.value || '-'}
          </dd>
        </div>
      ))}
    </dl>
  )
}
