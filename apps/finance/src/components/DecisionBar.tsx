import type { ReactNode } from 'react'
import { useTouchTyping } from '../hooks/useTouchTyping'
import { cn } from '../lib/cn'

/**
 * Keeps a screen's decision in reach: fixed to the bottom on phones (right padding
 * clears the chat button), a plain sticky row under the masthead from sm up. Render it above the
 * content and put DecisionBarSpacer at the end so the last row is not hidden on phones.
 * Hidden on phones while the keyboard is up, where iOS would float it over the field.
 */
export default function DecisionBar({
  leading,
  hideOnPhone = false,
  children
}: {
  leading?: ReactNode
  hideOnPhone?: boolean
  children: ReactNode
}) {
  const typing = useTouchTyping()
  return (
    <div
      className={cn(
        (typing || hideOnPhone) && 'max-sm:hidden',
        'fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-finance-border bg-finance-panel pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-4 pr-20 pt-3 sm:sticky sm:top-14 sm:bottom-auto sm:z-20 sm:mb-4 sm:border-b sm:border-t-0 sm:bg-[var(--finance-bg)] sm:px-0 sm:py-3'
      )}
    >
      <div className="min-w-0 text-sm text-finance-body">{leading}</div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  )
}

export function DecisionBarSpacer() {
  return <div aria-hidden="true" className="h-20 sm:hidden" />
}
