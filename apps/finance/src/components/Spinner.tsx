import { Spinner as TuiSpinner } from 'trust-ui-react'
import { useTranslation } from 'react-i18next'

/**
 * Centred spinner for short, indeterminate waits where the result has no
 * predictable shape (sign-in, redirects). For pages, tables, lists and forms
 * use the shaped placeholders in ./skeletons instead — they avoid layout shift.
 */
export default function Spinner({ text }: { text?: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center justify-center py-12">
      <TuiSpinner size="md" label={text ?? t('common.loading')} showLabel />
    </div>
  )
}
