import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from 'trust-ui-react'
import { validateFiles } from '../lib/utils'
import { CloseIcon, DocumentIcon } from './Icons'
import FilePickerButton from './requestForm/FilePickerButton'
import { useObjectUrls } from './requestForm/useObjectUrls'

interface ExistingFile {
  url: string
  fileName: string
}

interface Props {
  files: File[]
  onFilesChange: (files: File[]) => void
  label?: string
  required?: boolean
  disabled?: boolean
  existingCount?: number
  existingLabel?: string
  existingFiles?: ExistingFile[]
  error?: string
}

function PreviewTile({
  name,
  url,
  isImage,
  action
}: {
  name: string
  url?: string
  isImage: boolean
  action?: React.ReactNode
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-finance-border bg-finance-surface">
      <div className="flex h-32 w-full items-center justify-center bg-finance-panel">
        {isImage ? (
          url && <img src={url} alt={name} className="h-full w-full object-contain" />
        ) : (
          <span className="flex items-center gap-1.5 text-xs text-finance-muted">
            <DocumentIcon className="h-6 w-6 shrink-0" />
            PDF
          </span>
        )}
      </div>
      <div className="flex min-h-9 items-center justify-between gap-1 border-t border-finance-border px-2 py-1">
        <span className="truncate text-xs text-finance-muted">{name}</span>
        {action}
      </div>
    </div>
  )
}

export default function FileUpload({
  files,
  onFilesChange,
  label,
  required = true,
  disabled = false,
  existingCount,
  existingLabel,
  existingFiles,
  error
}: Props) {
  const { t } = useTranslation()
  const [fileErrors, setFileErrors] = useState<string[]>([])
  const previewUrls = useObjectUrls(files)

  const handleFiles = (selected: File[]) => {
    const { valid, errors } = validateFiles(selected, t)
    setFileErrors(errors)
    onFilesChange([...files, ...valid])
  }

  const showExisting = files.length === 0

  return (
    <div className="mb-6" data-field="receipts">
      <p className="mb-1 text-sm font-medium text-finance-text-secondary">
        {label ?? t('field.receipts')}
        {required && <span className="text-finance-danger"> *</span>}
      </p>
      {showExisting && !!existingCount && existingCount > 0 && existingLabel && (
        <p className="mb-2 rounded border border-finance-border bg-finance-surface p-2 text-sm text-finance-muted">
          {existingLabel}
        </p>
      )}
      {showExisting && existingFiles && existingFiles.length > 0 && (
        <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {existingFiles.map((ef, i) => (
            <PreviewTile
              key={i}
              name={ef.fileName}
              url={ef.url}
              isImage={/\.(png|jpe?g|gif|webp)$/i.test(ef.fileName) || ef.url.includes('image')}
            />
          ))}
        </div>
      )}
      <FilePickerButton
        accept="image/*,.pdf"
        multiple
        disabled={disabled}
        invalid={!!error}
        status={
          files.length > 0
            ? t('form.filesSelected', { count: files.length })
            : t('form.noFilesSelected')
        }
        onFiles={handleFiles}
      />
      <p className="mt-1 text-xs text-finance-muted">
        {disabled ? t('form.receiptNotRequired') : t('form.receiptHint')}
      </p>
      {error && (
        <p className="mt-1 text-xs text-finance-danger" role="alert">
          {error}
        </p>
      )}
      {fileErrors.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm text-finance-danger">
          {fileErrors.map((err, i) => (
            <li key={i}>{err}</li>
          ))}
        </ul>
      )}
      {files.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {files.map((f, i) => (
            <PreviewTile
              key={i}
              name={f.name}
              url={previewUrls[i]}
              isImage={f.type.startsWith('image/')}
              action={
                <IconButton
                  shape="pill"
                  type="button"
                  variant="ghost"
                  size="sm"
                  label={`${t('common.delete')} ${f.name}`}
                  icon={<CloseIcon className="h-3.5 w-3.5" />}
                  onClick={() => onFilesChange(files.filter((_, j) => j !== i))}
                />
              }
            />
          ))}
        </div>
      )}
    </div>
  )
}
