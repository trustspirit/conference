import { formatAmount } from '../../lib/currency'

export function krw(value: unknown): string {
  return formatAmount(Number(value) || 0, 'KRW')
}

export function usd(value: number): string {
  return `$${value.toLocaleString('en-US')}`
}

export function usdOrDash(value: number): string {
  return value ? usd(value) : '-'
}
