import type { ReactNode } from 'react'
import { Button } from 'trust-ui-react'
import { useTouchTyping } from '../../hooks/useTouchTyping'
import { cn } from '../../lib/cn'

/**
 * Fixed to the bottom of the viewport on phones so submit is reachable from a
 * long item list. Fixed rather than sticky: a sticky bar stops at the end of
 * the form card and rides up with it at the bottom of the page. The spacer
 * keeps the last field clear of the bar; right padding leaves room for the
 * floating chat button. Hidden on phones while the keyboard is up.
 */
export default function RequestFormActions({
  leading,
  submitLabel,
  submitting,
  disabled = false
}: {
  leading?: ReactNode
  submitLabel: string
  submitting: boolean
  /** e.g. nothing to save yet */
  disabled?: boolean
}) {
  const typing = useTouchTyping()
  return (
    <>
      <div aria-hidden="true" className="h-16 sm:hidden" />
      <div
        className={cn(
          typing && 'max-sm:hidden',
          'fixed inset-x-0 bottom-0 z-10 flex items-center justify-between gap-3 border-t border-finance-border bg-finance-panel pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-4 pr-20 pt-3 sm:static sm:border-0 sm:bg-transparent sm:p-0'
        )}
      >
        <div className="min-w-0">{leading}</div>
        <Button
          shape="pill"
          type="submit"
          variant="primary"
          disabled={submitting || disabled}
          loading={submitting}
        >
          {submitLabel}
        </Button>
      </div>
    </>
  )
}
