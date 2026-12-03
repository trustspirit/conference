import type { ReactNode } from 'react'
import { Button } from 'trust-ui-react'

/**
 * Pinned to the bottom of the viewport on phones so submit is reachable from a
 * long item list; right padding leaves room for the floating chat button.
 */
export default function RequestFormActions({
  leading,
  submitLabel,
  submitting
}: {
  leading?: ReactNode
  submitLabel: string
  submitting: boolean
}) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex items-center justify-between gap-3 border-t border-finance-border bg-finance-panel py-3 pl-4 pr-20 sm:static sm:mx-0 sm:mb-0 sm:border-0 sm:bg-transparent sm:p-0">
      <div className="min-w-0">{leading}</div>
      <Button
        shape="pill"
        type="submit"
        variant="primary"
        disabled={submitting}
        loading={submitting}
      >
        {submitLabel}
      </Button>
    </div>
  )
}
