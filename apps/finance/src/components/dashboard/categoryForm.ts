import { useMemo, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { UNIQUE_BUDGET_CODES } from '../../constants/budgetCodes'

export function useBudgetCodeOptions() {
  const { t } = useTranslation()
  return useMemo(
    () =>
      UNIQUE_BUDGET_CODES.map((c) => ({
        value: String(c),
        label: `${c} — ${t(`budgetCode.${c}`)}`
      })),
    [t]
  )
}

export function parseAmountInput(raw: string): number {
  return Math.max(0, Math.trunc(Number(raw)) || 0)
}

/** Enter saves, Escape cancels — for inline editors that cannot sit inside a <form>. */
export function inlineEditKeys(onSave: () => void, onCancel: () => void) {
  return (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      onSave()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onCancel()
    }
  }
}
