export const MAX_UPLOAD_BYTES = 750 * 1024
export const ALLOWED_UPLOAD_TYPES: readonly string[] = [
  'image/png',
  'image/jpeg',
  'application/pdf'
]

/** Days a deleted project stays restorable before it is purged. */
export const PROJECT_DELETION_GRACE_DAYS = 10
