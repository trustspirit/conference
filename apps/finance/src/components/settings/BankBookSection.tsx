import { ChangeEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from 'trust-ui-react'
import { useAuth } from '../../contexts/AuthContext'
import { queryKeys } from '../../hooks/queries/queryKeys'
import { useUploadBankBook } from '../../hooks/queries/useCloudFunctions'
import { fileToBase64, validateBankBookFile } from '../../lib/utils'
import BankBookPreview from '../BankBookPreview'
import { cn } from '../../lib/cn'

const MAX_BANK_BOOK_BYTES = 750 * 1024

export default function BankBookSection({
  onPendingChange
}: {
  onPendingChange: (hasPendingFile: boolean) => void
}) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { appUser, updateAppUser } = useAuth()
  const queryClient = useQueryClient()
  const uploadBankBook = useUploadBankBook()
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const currentUrl = appUser?.bankBookUrl || appUser?.bankBookDriveUrl

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] ?? null
    e.target.value = ''
    if (!picked) return
    if (validateBankBookFile(picked)) {
      setError(
        picked.size > MAX_BANK_BOOK_BYTES
          ? t('settings.bankBookTooLarge', {
              name: picked.name,
              size: (picked.size / 1024).toFixed(0)
            })
          : t('validation.invalidFileType', { name: picked.name })
      )
      return
    }
    setError(null)
    // Upload as soon as a valid file is picked; no separate upload step.
    void upload(picked)
  }

  const upload = async (file: File) => {
    setFile(file)
    setUploading(true)
    onPendingChange(true)
    try {
      const data = await fileToBase64(file)
      const { storagePath, url } = await uploadBankBook.mutateAsync({
        file: { name: file.name, data }
      })
      await updateAppUser({ bankBookImage: '', bankBookPath: storagePath, bankBookUrl: url })
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all() })
      toast({ variant: 'success', message: t('settings.bankBookUploadSuccess') })
    } catch {
      toast({ variant: 'danger', message: t('settings.bankBookUploadFailed') })
    } finally {
      setFile(null)
      setUploading(false)
      onPendingChange(false)
    }
  }

  return (
    <div className="rounded-lg border border-finance-border p-3 sm:p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-finance-text">
          {t('field.bankBook')} <span className="text-finance-danger">*</span>
        </span>
        {currentUrl && (
          <a
            href={currentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-finance-primary underline-offset-2 hover:underline"
          >
            {t('settings.bankBookViewDrive')}
          </a>
        )}
      </div>

      {currentUrl && (
        <BankBookPreview
          url={currentUrl}
          alt={t('field.bankBook')}
          className="mb-3 rounded border border-finance-border"
        />
      )}

      {/* The native file button renders in the browser's language regardless of the
          app locale, so it sits behind a localized label that opens the same picker. */}
      <div className="flex flex-wrap items-center gap-2">
        <label
          className={cn(
            'inline-flex h-[var(--tui-control-sm)] items-center rounded-md border border-finance-border-hover bg-white px-3 text-sm font-medium text-finance-primary focus-within:ring-2 focus-within:ring-finance-selected-ring',
            uploading
              ? 'cursor-not-allowed opacity-60'
              : 'cursor-pointer hover:bg-finance-primary-subtle'
          )}
        >
          <input
            type="file"
            accept=".png,.jpg,.jpeg,.pdf"
            onChange={handleChange}
            disabled={uploading}
            className="sr-only"
          />
          {uploading
            ? t('settings.bankBookUploadingButton')
            : currentUrl
              ? t('settings.bankBookChange')
              : t('form.chooseFiles')}
        </label>
        {(file || !currentUrl) && (
          <span className="min-w-0 truncate text-sm text-finance-muted">
            {file ? file.name : t('form.noFilesSelected')}
          </span>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-finance-danger">{error}</p>}
      <p className="mt-2 text-xs text-finance-muted">
        {t('settings.bankBookFileHint')}{' '}
        {currentUrl
          ? t('settings.bankBookReplaceHint')
          : `${t('settings.bankBookRequiredHint')} ${t('settings.bankBookSavedOnPick')}`}
      </p>
    </div>
  )
}
