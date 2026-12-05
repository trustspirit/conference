import { cn } from '../lib/cn'

const toneRule: Record<string, string> = {
  gray: 'bg-finance-primary',
  yellow: 'bg-finance-neutral',
  green: 'bg-finance-accent',
  blue: 'bg-finance-primary',
  red: 'bg-finance-danger'
}

export default function StatCard({
  label,
  value,
  color = 'gray',
  icon,
  sub
}: {
  label: string
  value: string
  color?: string
  icon?: React.ReactNode
  sub?: string
}) {
  return (
    <div className="finance-panel overflow-hidden rounded-lg p-4">
      <div className="mb-1 flex items-center gap-2">
        {icon}
        <p className="text-xs text-finance-muted">{label}</p>
      </div>
      <p className="text-lg font-bold tabular-nums text-finance-text">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-finance-muted">{sub}</p>}
      <div className={cn('mt-3 h-0.5 w-full', toneRule[color] ?? toneRule.gray)} />
    </div>
  )
}
