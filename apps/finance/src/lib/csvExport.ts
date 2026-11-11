import type { PaymentRequest, RequestItem, Settlement } from '../types'
import i18n from 'i18next'
import { formatFirestoreDate } from './utils'
import { getItemCurrency } from './currency'

type FlattenedItem = {
  request: PaymentRequest
  item: RequestItem
}

function flattenToBudgetCodeRows(requests: PaymentRequest[]): FlattenedItem[] {
  return requests
    .flatMap((req) => req.items.map((item) => ({ request: req, item })))
    .sort((a, b) => {
      if (a.item.budgetCode !== b.item.budgetCode) {
        return a.item.budgetCode - b.item.budgetCode
      }
      return a.request.date.localeCompare(b.request.date)
    })
}

/**
 * Quote a CSV field. Text that a spreadsheet would evaluate as a formula
 * (leading `=`, `+`, `-`, `@`, tab or CR) is prefixed with an apostrophe so it
 * stays literal; plain numbers such as `-5000` are left untouched.
 */
export function escapeCsvField(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) && !/^[+-]?\d+(\.\d+)?$/.test(value) ? `'${value}` : value
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n') || safe.includes('\r')) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

function getStatusLabel(status: string): string {
  return i18n.t(`status.${status}`, status)
}

function getCommitteeLabel(committee: string): string {
  return i18n.t(`committee.${committee}Short`, committee)
}

export type CsvColumnKey =
  | 'payee'
  | 'committee'
  | 'budgetCode'
  | 'totalAmount'
  | 'totalAmountUsd'
  | 'currency'
  | 'settlementStatus'
  | 'date'
  | 'phone'
  | 'bank'
  | 'bankAccount'
  | 'comments'
  | 'requestedBy'
  | 'reviewedBy'
  | 'approvedBy'
  | 'rejectedBy'
  | 'rejectionReason'
  | 'itemDescriptions'

export const DEFAULT_CSV_COLUMNS: CsvColumnKey[] = [
  'payee',
  'committee',
  'budgetCode',
  'totalAmount',
  'settlementStatus'
]

export const OPTIONAL_CSV_COLUMNS: CsvColumnKey[] = [
  'totalAmountUsd',
  'currency',
  'date',
  'phone',
  'bank',
  'bankAccount',
  'comments',
  'requestedBy',
  'reviewedBy',
  'approvedBy',
  'rejectedBy',
  'rejectionReason',
  'itemDescriptions'
]

export type SettlementCsvColumnKey =
  | 'payee'
  | 'committee'
  | 'budgetCode'
  | 'totalAmount'
  | 'totalAmountUsd'
  | 'currency'
  | 'requestDate'
  | 'date'
  | 'bank'
  | 'bankAccount'
  | 'itemDescriptions'
  | 'approvedBy'

export const DEFAULT_SETTLEMENT_CSV_COLUMNS: SettlementCsvColumnKey[] = [
  'payee',
  'committee',
  'budgetCode',
  'totalAmount',
  'requestDate',
  'date'
]

export const OPTIONAL_SETTLEMENT_CSV_COLUMNS: SettlementCsvColumnKey[] = [
  'totalAmountUsd',
  'currency',
  'bank',
  'bankAccount',
  'itemDescriptions',
  'approvedBy'
]

export function getSettlementCsvColumnLabel(key: SettlementCsvColumnKey): string {
  const labels: Record<SettlementCsvColumnKey, string> = {
    payee: i18n.t('field.payee'),
    committee: i18n.t('field.committee'),
    budgetCode: i18n.t('field.budgetCode'),
    totalAmount: i18n.t('field.totalAmount') + ' (KRW)',
    totalAmountUsd: i18n.t('field.totalAmount') + ' (USD)',
    currency: i18n.t('field.currency'),
    requestDate: i18n.t('field.requestDate'),
    date: i18n.t('settlement.settlementDate'),
    bank: i18n.t('field.bank'),
    bankAccount: i18n.t('field.bankAccount'),
    itemDescriptions: i18n.t('field.items'),
    approvedBy: i18n.t('field.approvedBy')
  }
  return labels[key]
}

export function getCsvColumnLabel(key: CsvColumnKey): string {
  const labels: Record<CsvColumnKey, string> = {
    payee: i18n.t('field.payee'),
    committee: i18n.t('field.committee'),
    budgetCode: i18n.t('field.budgetCode'),
    totalAmount: i18n.t('field.totalAmount') + ' (KRW)',
    totalAmountUsd: i18n.t('field.totalAmount') + ' (USD)',
    currency: i18n.t('field.currency'),
    settlementStatus: i18n.t('field.settlementStatus'),
    date: i18n.t('field.date'),
    phone: i18n.t('field.phone'),
    bank: i18n.t('field.bank'),
    bankAccount: i18n.t('field.bankAccount'),
    comments: i18n.t('field.comments'),
    requestedBy: i18n.t('field.requestedBy'),
    reviewedBy: i18n.t('approval.reviewedByLabel', i18n.t('approval.reviewedBy', 'Reviewed By')),
    approvedBy: i18n.t('field.approvedBy'),
    rejectedBy: i18n.t('approval.rejectedBy', 'Rejected By'),
    rejectionReason: i18n.t('approval.rejectionReason', 'Rejection Reason'),
    itemDescriptions: i18n.t('field.items')
  }
  return labels[key]
}

function getCsvCellValue(req: PaymentRequest, key: CsvColumnKey): string {
  switch (key) {
    case 'payee':
      return req.payee
    case 'committee':
      return getCommitteeLabel(req.committee)
    case 'budgetCode':
      return [...new Set(req.items.map((item) => String(item.budgetCode)))].join('/')
    case 'totalAmount':
      return String(req.totalAmount)
    case 'totalAmountUsd':
      return req.totalAmountUsd ? String(req.totalAmountUsd) : ''
    case 'currency':
      return [...new Set(req.items.map(getItemCurrency))].sort().join('/')
    case 'settlementStatus':
      return getStatusLabel(req.status)
    case 'date':
      return req.date
    case 'phone':
      return req.phone
    case 'bank':
      return req.bankName
    case 'bankAccount':
      return req.bankAccount
    case 'comments':
      return req.comments || ''
    case 'requestedBy':
      return req.requestedBy?.name || ''
    case 'reviewedBy':
      return req.reviewedBy?.name || ''
    case 'approvedBy':
      return req.approvedBy?.name || ''
    case 'rejectedBy':
      return req.rejectedBy?.name || ''
    case 'rejectionReason':
      return req.rejectionReason || ''
    case 'itemDescriptions':
      return req.items.map((item) => item.description).join(', ')
    default: {
      const _exhaustive: never = key
      return _exhaustive
    }
  }
}

function getBudgetCodeCsvCellValue(flattened: FlattenedItem, key: CsvColumnKey): string {
  const { request: req, item } = flattened
  switch (key) {
    case 'budgetCode':
      return String(item.budgetCode)
    case 'totalAmount':
      return getItemCurrency(item) === 'KRW' ? String(item.amount) : ''
    case 'totalAmountUsd':
      return getItemCurrency(item) === 'USD' ? String(item.amount) : ''
    case 'currency':
      return getItemCurrency(item)
    case 'itemDescriptions':
      return item.description
    case 'payee':
      return req.payee
    case 'committee':
      return getCommitteeLabel(req.committee)
    case 'settlementStatus':
      return getStatusLabel(req.status)
    case 'date':
      return req.date
    case 'phone':
      return req.phone
    case 'bank':
      return req.bankName
    case 'bankAccount':
      return req.bankAccount
    case 'comments':
      return req.comments || ''
    case 'requestedBy':
      return req.requestedBy?.name || ''
    case 'reviewedBy':
      return req.reviewedBy?.name || ''
    case 'approvedBy':
      return req.approvedBy?.name || ''
    case 'rejectedBy':
      return req.rejectedBy?.name || ''
    case 'rejectionReason':
      return req.rejectionReason || ''
    default: {
      const _exhaustive: never = key
      return _exhaustive
    }
  }
}

export function exportRequestsCsv(requests: PaymentRequest[], columns?: CsvColumnKey[]) {
  const cols = columns ?? DEFAULT_CSV_COLUMNS

  const header = cols.map((key) => escapeCsvField(getCsvColumnLabel(key)))

  const rows = requests.map((req) =>
    cols.map((key) => escapeCsvField(getCsvCellValue(req, key))).join(',')
  )

  const bom = '\uFEFF'
  const csv = bom + [header.join(','), ...rows].join('\n')

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `requests_${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

export function exportRequestsByBudgetCodeCsv(
  requests: PaymentRequest[],
  columns?: CsvColumnKey[]
) {
  const cols = columns ?? DEFAULT_CSV_COLUMNS
  const header = cols.map((key) => escapeCsvField(getCsvColumnLabel(key)))
  const flattened = flattenToBudgetCodeRows(requests)
  const rows = flattened.map((f) =>
    cols.map((key) => escapeCsvField(getBudgetCodeCsvCellValue(f, key))).join(',')
  )
  const bom = '\uFEFF'
  const csv = bom + [header.join(','), ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `requests_by_budget_${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

type FlattenedSettlement = {
  settlement: Settlement
  item: RequestItem
}

function getEarliestRequestDate(
  settlement: Settlement,
  requestDateMap: Map<string, string>
): string {
  return (
    settlement.requestIds
      .map((id) => requestDateMap.get(id) ?? '')
      .filter(Boolean)
      .sort()[0] ?? ''
  )
}

function flattenSettlementsToBudgetCodeRows(
  settlements: Settlement[],
  requestDateMap: Map<string, string>
): FlattenedSettlement[] {
  return settlements
    .flatMap((s) => s.items.map((item) => ({ settlement: s, item })))
    .sort((a, b) => {
      if (a.item.budgetCode !== b.item.budgetCode) {
        return a.item.budgetCode - b.item.budgetCode
      }
      const aDate = getEarliestRequestDate(a.settlement, requestDateMap)
      const bDate = getEarliestRequestDate(b.settlement, requestDateMap)
      return aDate.localeCompare(bDate)
    })
}

function getSettlementBudgetCodeCsvCellValue(
  flattened: FlattenedSettlement,
  key: SettlementCsvColumnKey,
  requestDateMap: Map<string, string>
): string {
  const { settlement: s, item } = flattened
  switch (key) {
    case 'budgetCode':
      return String(item.budgetCode)
    case 'totalAmount':
      return getItemCurrency(item) === 'KRW' ? String(item.amount) : ''
    case 'totalAmountUsd':
      return getItemCurrency(item) === 'USD' ? String(item.amount) : ''
    case 'currency':
      return getItemCurrency(item)
    case 'itemDescriptions':
      return item.description
    case 'payee':
      return s.payee
    case 'committee':
      return getCommitteeLabel(s.committee)
    case 'requestDate':
      return getEarliestRequestDate(s, requestDateMap)
    case 'date':
      return formatFirestoreDate(s.createdAt)
    case 'bank':
      return s.bankName || ''
    case 'bankAccount':
      return s.bankAccount || ''
    case 'approvedBy':
      return s.approvedBy?.name || ''
    default: {
      const _exhaustive: never = key
      return _exhaustive
    }
  }
}

function getSettlementCsvCellValue(
  s: Settlement,
  key: SettlementCsvColumnKey,
  requestDateMap?: Map<string, string>
): string {
  switch (key) {
    case 'payee':
      return s.payee
    case 'committee':
      return getCommitteeLabel(s.committee)
    case 'budgetCode':
      return [...new Set(s.items.map((i) => String(i.budgetCode)))].join('/')
    case 'totalAmount':
      return String(s.totalAmount)
    case 'totalAmountUsd':
      return s.totalAmountUsd ? String(s.totalAmountUsd) : ''
    case 'currency':
      return [...new Set(s.items.map(getItemCurrency))].sort().join('/')
    case 'requestDate':
      return requestDateMap ? getEarliestRequestDate(s, requestDateMap) : ''
    case 'date':
      return formatFirestoreDate(s.createdAt)
    case 'bank':
      return s.bankName || ''
    case 'bankAccount':
      return s.bankAccount || ''
    case 'itemDescriptions':
      return s.items.map((i) => i.description).join(', ')
    case 'approvedBy':
      return s.approvedBy?.name || ''
    default: {
      const _exhaustive: never = key
      return _exhaustive
    }
  }
}

export function exportSettlementsCsv(
  settlements: Settlement[],
  requestDateMap: Map<string, string>,
  columns: SettlementCsvColumnKey[] = DEFAULT_SETTLEMENT_CSV_COLUMNS
) {
  const header = columns.map((key) => escapeCsvField(getSettlementCsvColumnLabel(key)))
  const rows = settlements.map((s) =>
    columns
      .map((key) => escapeCsvField(getSettlementCsvCellValue(s, key, requestDateMap)))
      .join(',')
  )
  const bom = '\uFEFF'
  const csv = bom + [header.join(','), ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `settlements_${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

export function exportSettlementsByBudgetCodeCsv(
  settlements: Settlement[],
  requestDateMap: Map<string, string>,
  columns: SettlementCsvColumnKey[] = DEFAULT_SETTLEMENT_CSV_COLUMNS
) {
  const header = columns.map((key) => escapeCsvField(getSettlementCsvColumnLabel(key)))
  const flattened = flattenSettlementsToBudgetCodeRows(settlements, requestDateMap)
  const rows = flattened.map((f) =>
    columns
      .map((key) => escapeCsvField(getSettlementBudgetCodeCsvCellValue(f, key, requestDateMap)))
      .join(',')
  )
  const bom = '\uFEFF'
  const csv = bom + [header.join(','), ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `settlements_by_budget_${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
}
