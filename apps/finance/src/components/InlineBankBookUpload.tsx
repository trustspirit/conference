import { useTranslation } from 'react-i18next'
import BankBookFileField from './requestForm/BankBookFileField'

interface Props {
  file: File | null
  error: string | null
  onFileChange: (file: File | null) => void
  onErrorChange: (error: string | null) => void
  requiredError?: string
}

export default function InlineBankBookUpload({
  file,
  error,
  onFileChange,
  onErrorChange,
  requiredError
}: Props) {
  const { t } = useTranslation()

  return (
    <div
      className="mb-6 rounded-lg border border-finance-border bg-finance-surface p-4"
      data-field="bankBook"
    >
      <BankBookFileField
        label={t('form.bankBookUploadInline')}
        hint={t('form.bankBookUploadInlineHint')}
        file={file}
        error={error ?? requiredError ?? null}
        onFileChange={onFileChange}
        onErrorChange={onErrorChange}
      />
    </div>
  )
}
