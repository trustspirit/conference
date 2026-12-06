import { Checkbox } from 'trust-ui-react'
import { cn } from '../lib/cn'

/**
 * Mobile select-all control above a card list. A plain toolbar row, not a card,
 * inset so its checkbox lines up with the checkboxes inside the cards below.
 */
export default function SelectAllBar({
  label,
  checked,
  indeterminate,
  onChange,
  inset
}: {
  label: string
  checked: boolean
  indeterminate?: boolean
  onChange: () => void
  inset: 'p-3' | 'p-4'
}) {
  return (
    <label
      className={cn(
        'flex w-fit cursor-pointer items-center gap-3 border border-transparent py-1 text-sm text-finance-muted',
        inset === 'p-4' ? 'px-4' : 'px-3'
      )}
    >
      <Checkbox checked={checked} indeterminate={indeterminate} onChange={onChange} />
      {label}
    </label>
  )
}
