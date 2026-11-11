import type { TFunction } from 'i18next'
import { CheckInStateError } from '../services/firebase'
import { getErrorMessage } from './errorMessage'

/** Maps a failed check-in/out to a message, including "someone else already did it". */
export function getCheckInErrorMessage(error: unknown, t: TFunction, fallback: string): string {
  if (error instanceof CheckInStateError) {
    return t(
      error.reason === 'already-checked-in' ? 'toast.alreadyCheckedIn' : 'toast.alreadyCheckedOut'
    )
  }
  return getErrorMessage(error, fallback)
}
