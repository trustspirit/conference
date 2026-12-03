import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from 'trust-ui-react'
import SignaturePad, { SignaturePadRef } from './SignaturePad'

interface Props {
  onChange: (dataUrl: string) => void
}

export default function InlineSignaturePad({ onChange }: Props) {
  const { t } = useTranslation()
  const padRef = useRef<SignaturePadRef>(null)

  return (
    <div className="mb-6 rounded-lg border border-finance-border bg-finance-surface p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="block text-sm font-medium text-finance-text-secondary">
          {t('form.signatureInline')} <span className="text-finance-danger">*</span>
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={() => padRef.current?.clear()}>
          {t('common.clear')}
        </Button>
      </div>
      <SignaturePad ref={padRef} onChange={onChange} />
      <p className="mt-1 text-xs text-finance-muted">{t('form.signatureInlineHint')}</p>
    </div>
  )
}
