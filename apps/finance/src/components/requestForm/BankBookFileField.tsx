import { useTranslation } from 'react-i18next'
import { UPLOAD_ACCEPT, uploadFileError } from '../../lib/uploadLimits'
import BankBookPreview from '../BankBookPreview'
import FilePickerButton from './FilePickerButton'
import { useObjectUrl } from './useObjectUrls'

interface Props {
  label: string
  hint: string
  file: File | null
  error: string | null
  onFileChange: (file: File | null) => void
  onErrorChange: (error: string | null) => void
  /** Shown until a new file is picked (resubmission keeps the original copy). */
  existingUrl?: string
  existingNotice?: string
  showPreview?: boolean
}

export default function BankBookFileField({
  label,
  hint,
  file,
  error,
  onFileChange,
  onErrorChange,
  existingUrl,
  existingNotice,
  showPreview = false
}: Props) {
  const { t } = useTranslation()
  const previewUrl = useObjectUrl(showPreview ? file : null)

  const handleFiles = ([picked]: File[]) => {
    const validationError = uploadFileError(picked, t)
    if (validationError) {
      onErrorChange(validationError)
      onFileChange(null)
      return
    }
    onErrorChange(null)
    onFileChange(picked)
  }

  const preview = file
    ? previewUrl && { url: previewUrl, isPdf: file.type === 'application/pdf' }
    : existingUrl && { url: existingUrl, isPdf: undefined }

  return (
    <div>
      <p className="mb-1 text-sm font-medium text-finance-text-secondary">
        {label}
        <span className="text-finance-danger"> *</span>
      </p>
      {existingUrl && !file && existingNotice && (
        <p className="finance-success-text mb-1 text-xs">{existingNotice}</p>
      )}
      <FilePickerButton
        accept={UPLOAD_ACCEPT}
        invalid={!!error}
        status={
          file ? `${file.name} (${(file.size / 1024).toFixed(0)}KB)` : t('form.noFilesSelected')
        }
        onFiles={handleFiles}
      />
      {error && (
        <p className="mt-1 text-xs text-finance-danger" role="alert">
          {error}
        </p>
      )}
      {showPreview && preview && (
        <div className="mt-2 inline-block overflow-hidden rounded-lg border border-finance-border">
          <BankBookPreview
            url={preview.url}
            alt={label}
            maxHeight="max-h-48"
            className="bg-finance-surface object-contain"
            isPdf={preview.isPdf}
          />
        </div>
      )}
      <p className="mt-1 text-xs text-finance-muted">{hint}</p>
    </div>
  )
}
