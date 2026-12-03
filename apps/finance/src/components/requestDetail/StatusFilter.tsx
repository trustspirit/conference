import { Select, Tabs } from 'trust-ui-react'

interface Option<T extends string> {
  value: T
  label: string
}

interface Props<T extends string> {
  value: T
  options: Option<T>[]
  onChange: (value: T) => void
  label: string
  className?: string
}

/** Request-status filter: a tab strip on wide screens, a select on phones so it never scrolls sideways. */
export default function StatusFilter<T extends string>({
  value,
  options,
  onChange,
  label,
  className = ''
}: Props<T>) {
  return (
    <div className={className}>
      <div className="sm:hidden">
        <Select
          size="sm"
          fullWidth
          aria-label={label}
          options={options}
          value={value}
          onChange={(v) => onChange(v as T)}
        />
      </div>
      <div className="hidden sm:block">
        <Tabs variant="pill" value={value} onChange={(v) => onChange(v as T)}>
          <Tabs.List>
            {options.map((o) => (
              <Tabs.Trigger key={o.value} value={o.value}>
                {o.label}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
        </Tabs>
      </div>
    </div>
  )
}
