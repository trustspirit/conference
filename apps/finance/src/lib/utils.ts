import { BANKS } from '../constants/banks'
import type { PaymentRequest } from '../types'

/** 전화번호 자동 포맷 (010-0000-0000) */
export function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 3) return digits
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
}

/** 계좌번호 자동 포맷 (은행별 패턴) */
export function formatBankAccount(value: string, bankName: string): string {
  const bank = BANKS.find((b) => b.name === bankName)
  const digits = value.replace(/\D/g, '').slice(0, bank?.maxDigits ?? 16)
  if (!bank || bank.format.length === 0) return digits

  let result = ''
  let pos = 0
  for (const len of bank.format) {
    if (pos >= digits.length) break
    if (pos > 0) result += '-'
    result += digits.slice(pos, pos + len)
    pos += len
  }
  return result
}

/** File → base64 data URL 변환 */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.readAsDataURL(file)
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
  })
}

/** Coerce any common Firestore Timestamp shape (instance, plain `{seconds}`,
 *  admin-style `{_seconds}`, ISO string, millis number) to a `Date`. Returns
 *  `new Date(0)` for null/undefined/unrecognized shapes so callers can sort
 *  deterministically without NaN propagation. */
export function firestoreToDate(value: unknown): Date {
  if (!value) return new Date(0)
  if (value instanceof Date) return value
  if (typeof value === 'number') {
    const d = new Date(value)
    return isNaN(d.getTime()) ? new Date(0) : d
  }
  if (typeof value === 'string') {
    const d = new Date(value)
    return isNaN(d.getTime()) ? new Date(0) : d
  }
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>
    if (typeof v.toDate === 'function') return (v.toDate as () => Date)()
    if (typeof v.toMillis === 'function') return new Date((v.toMillis as () => number)())
    if (typeof v.seconds === 'number') return new Date(v.seconds * 1000)
    if (typeof v._seconds === 'number') return new Date(v._seconds * 1000)
  }
  return new Date(0)
}

/** Firestore Timestamp → 한국어 날짜 문자열 */
export function formatFirestoreDate(date: unknown): string {
  if (date && typeof date === 'object' && 'toDate' in date) {
    return (date as { toDate: () => Date }).toDate().toLocaleDateString('ko-KR')
  }
  return '-'
}

/** Firestore Timestamp → HH:MM 시간 문자열 */
export function formatFirestoreTime(date: unknown): string {
  if (date && typeof date === 'object' && 'toDate' in date) {
    const d = (date as { toDate: () => Date }).toDate()
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }
  return ''
}

/** First item's description, with the count of the rest. */
export function requestPurpose(req: Pick<PaymentRequest, 'items'>): string {
  const first = req.items[0]?.description ?? ''
  return req.items.length > 1 ? `${first} +${req.items.length - 1}` : first
}
