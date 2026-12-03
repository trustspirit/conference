import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from 'trust-ui-react'

interface Props {
  accept: string
  multiple?: boolean
  disabled?: boolean
  status: string
  invalid?: boolean
  onFiles: (files: File[]) => void
}

/**
 * The native file button renders in the browser's language ("Choose Files /
 * No file chosen") regardless of the app locale, so the input stays hidden and
 * a localized button opens the same picker.
 */
export default function FilePickerButton({
  accept,
  multiple,
  disabled,
  status,
  invalid,
  onFiles
}: Props) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="flex flex-wrap items-center gap-3">
      <input
        ref={inputRef}
        type="file"
        multiple={multiple}
        accept={accept}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(e) => {
          const selected = Array.from(e.target.files || [])
          // Cleared so picking the same file again after removing it still fires change.
          e.target.value = ''
          if (selected.length > 0) onFiles(selected)
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onClick={() => inputRef.current?.click()}
      >
        {t('form.chooseFiles')}
      </Button>
      <span className="min-w-0 truncate text-sm text-finance-muted">{status}</span>
    </div>
  )
}
