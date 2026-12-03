import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Spinner } from 'trust-ui-react'

interface Props {
  open: boolean
  text?: string
}

export default function ProcessingOverlay({ open, text }: Props) {
  const { t } = useTranslation()

  useEffect(() => {
    if (!open) return
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4">
      <div
        role="status"
        aria-live="assertive"
        className="finance-panel flex items-center gap-3 rounded-lg px-5 py-4"
      >
        <Spinner size="md" label={text ?? t('common.processingMessage')} />
        <p className="text-sm font-medium text-finance-text">
          {text ?? t('common.processingMessage')}
        </p>
      </div>
    </div>
  )
}
