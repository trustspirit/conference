import type { FieldError } from './requestFormModel'

const FOCUSABLE =
  'input:not([disabled]):not([type="file"]):not([tabindex="-1"]), textarea:not([disabled]), button:not([disabled]), [tabindex="0"]'

/**
 * Moves focus to the first field that failed validation. Errors without a field
 * on screen (e.g. "no changes") fall back to the summary banner.
 */
export function focusFirstInvalid(
  form: HTMLElement | null,
  errors: FieldError[],
  summary: HTMLElement | null
) {
  const first = errors[0]
  if (!first) return
  const selector =
    first.itemIndex !== undefined
      ? `[data-field="item-${first.itemIndex}"]`
      : `[data-field="${first.field}"]`
  const container = form?.querySelector<HTMLElement>(selector)
  const target = container?.querySelector<HTMLElement>(FOCUSABLE) ?? summary
  if (!target) return
  ;(container ?? target).scrollIntoView({ behavior: 'smooth', block: 'center' })
  target.focus({ preventScroll: true })
}
