import { formatFirestoreTime } from '../lib/utils'

/** Submission time (HH:MM) shown next to a request's date. */
export default function CreatedAtTime({ value }: { value: unknown }) {
  const time = formatFirestoreTime(value)
  if (!time) return null
  return <span className="ml-1.5 text-xs font-normal text-finance-muted">{time}</span>
}
