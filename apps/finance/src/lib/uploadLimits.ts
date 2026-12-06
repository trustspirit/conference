import type { TFunction } from 'i18next'
import { ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_BYTES } from '../../functions/src/shared/limits'

const ALLOWED_UPLOAD_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.pdf']
export const UPLOAD_ACCEPT = ALLOWED_UPLOAD_EXTENSIONS.join(',')

/** Localized reason the file can't be uploaded, or null when it can. */
export function uploadFileError(file: File, t: TFunction): string | null {
  const ext = '.' + file.name.split('.').pop()?.toLowerCase()
  if (!ALLOWED_UPLOAD_TYPES.includes(file.type) && !ALLOWED_UPLOAD_EXTENSIONS.includes(ext)) {
    return t('validation.invalidFileType', { name: file.name })
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return t('validation.fileTooLarge', {
      name: file.name,
      size: (file.size / 1024).toFixed(0),
      max: MAX_UPLOAD_BYTES / 1024
    })
  }
  return null
}

export function validateFiles(files: File[], t: TFunction): { valid: File[]; errors: string[] } {
  const errors: string[] = []
  const valid: File[] = []
  for (const f of files) {
    const error = uploadFileError(f, t)
    if (error) errors.push(error)
    else valid.push(f)
  }
  return { valid, errors }
}
