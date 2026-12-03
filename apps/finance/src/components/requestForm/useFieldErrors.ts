import { useCallback, useState } from 'react'
import type { FieldError, RequestFormField } from './requestFormModel'

/**
 * Errors from the last submit attempt. Editing a field drops its message (and the
 * form-wide "no changes" one), so the summary only lists what is still wrong.
 */
export function useFieldErrors() {
  const [errors, setErrors] = useState<FieldError[]>([])

  const clear = useCallback((...fields: RequestFormField[]) => {
    setErrors((prev) => {
      const next = prev.filter((e) => e.field !== 'changes' && !fields.includes(e.field))
      return next.length === prev.length ? prev : next
    })
  }, [])

  return { errors, setErrors, clear }
}
