import { Button, Select } from 'trust-ui-react'

export interface FilterChipOption<T extends string> {
  value: T
  label: string
  swatch?: string
}

interface Props<T extends string> {
  options: FilterChipOption<T>[]
  value: T
  onChange: (value: T) => void
  ariaLabel: string
}

/** Single-select filter: a wrapped row of toggle buttons from `sm` up, a compact select on phones. */
export default function FilterChips<T extends string>({
  options,
  value,
  onChange,
  ariaLabel
}: Props<T>) {
  return (
    <>
      <div className="mb-3 sm:hidden">
        <Select
          size="sm"
          fullWidth
          aria-label={ariaLabel}
          options={options.map((o) => ({ value: o.value, label: o.label }))}
          value={value}
          onChange={(v) => onChange(v as T)}
        />
      </div>
      <div role="group" aria-label={ariaLabel} className="mb-3 hidden flex-wrap gap-1.5 sm:flex">
        {options.map((o) => (
          <Button
            key={o.value}
            type="button"
            size="sm"
            variant={o.value === value ? 'primary' : 'outline'}
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
            startIcon={
              o.swatch ? (
                <span
                  aria-hidden
                  className="inline-block h-2 w-2 rounded-sm"
                  style={{ backgroundColor: o.swatch }}
                />
              ) : undefined
            }
          >
            {o.label}
          </Button>
        ))}
      </div>
    </>
  )
}
