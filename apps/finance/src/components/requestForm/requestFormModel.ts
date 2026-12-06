import type { TFunction } from 'i18next'
import type { AppUser, Committee, RequestItem } from '../../types'

export const MAX_ITEMS = 10
export const DEFAULT_SESSION = '한국'

export const emptyItem = (): RequestItem => ({ description: '', budgetCode: 0, amount: 0 })
export const isValidItem = (item: RequestItem) => !!item.description && item.amount > 0

/** Receipts are optional only when every coded row is car transport (its proof is the route map). */
export function isOnlyCarTransport(items: RequestItem[]): boolean {
  return (
    items.some((item) => item.transportDetail?.transportType === 'car') &&
    items
      .filter((item) => item.budgetCode > 0)
      .every((item) => item.transportDetail?.transportType === 'car')
  )
}

export interface RequesterValues {
  payee: string
  phone: string
  bankName: string
  bankAccount: string
  date: string
  committee: Committee
}

export type RequestFormField =
  | keyof RequesterValues
  | 'items'
  | 'receipts'
  | 'signature'
  | 'bankBook'
  | 'vendorBankBook'
  | 'changes'

export interface FieldError {
  field: RequestFormField
  message: string
  /** Row in the full (unfiltered) item list the message belongs to. */
  itemIndex?: number
}

interface ValidationInput {
  values: RequesterValues
  items: RequestItem[]
  isVendorRequest: boolean
  isCorporateCard: boolean
  hasReceipts: boolean
  appUser: AppUser | null
  inlineSignature: string
  hasInlineBankBook: boolean
  hasVendorBankBook: boolean
}

/** A regular request needs the requester's own bank book; vendor and corporate-card ones don't. */
export function needsProfileBankBook(
  appUser: AppUser | null,
  isVendorRequest: boolean,
  isCorporateCard: boolean
): boolean {
  return !isVendorRequest && !isCorporateCard && !appUser?.bankBookUrl && !appUser?.bankBookDriveUrl
}

export function validateRequestForm(input: ValidationInput, t: TFunction): FieldError[] {
  const { values, items, isVendorRequest, isCorporateCard, appUser } = input
  const errors: FieldError[] = []
  const add = (field: RequestFormField, key: string, itemIndex?: number) =>
    errors.push({ field, message: t(key), itemIndex })

  if (!values.payee.trim()) add('payee', 'validation.payeeRequired')
  if (!values.phone.trim()) add('phone', 'validation.phoneRequired')
  if (!isCorporateCard) {
    if (!values.bankName.trim()) add('bankName', 'validation.bankRequired')
    if (!values.bankAccount.trim()) add('bankAccount', 'validation.bankAccountRequired')
  }
  if (!values.date) add('date', 'validation.dateRequired')

  const validRows = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => isValidItem(item))
  const incompleteIndex = items.findIndex(
    (item) => !isValidItem(item) && (!!item.description || item.amount > 0)
  )
  if (incompleteIndex >= 0) add('items', 'validation.itemIncomplete', incompleteIndex)
  else if (validRows.length === 0) add('items', 'validation.itemsRequired', 0)

  const missingBudgetCode = validRows.find(({ item }) => !item.budgetCode)
  if (missingBudgetCode) add('items', 'validation.budgetCodeRequired', missingBudgetCode.index)

  for (const { item, index } of validRows) {
    const detail = item.transportDetail
    if (!detail) continue
    const transportError = !detail.transportType
      ? 'validation.transportTypeRequired'
      : !detail.tripType
        ? 'validation.transportTripTypeRequired'
        : !detail.departure?.trim()
          ? 'validation.transportDepartureRequired'
          : !detail.destination?.trim()
            ? 'validation.transportDestinationRequired'
            : detail.transportType === 'car' && !detail.distanceKm
              ? 'validation.transportDistanceRequired'
              : null
    if (transportError) {
      add('items', transportError, index)
      break
    }
  }

  if (!isOnlyCarTransport(items) && !input.hasReceipts)
    add('receipts', 'validation.receiptsRequired')

  const hasSignature = !!appUser?.signature || (!isVendorRequest && !!input.inlineSignature)
  if (!hasSignature)
    add(
      'signature',
      isVendorRequest ? 'validation.vendorSignatureRequired' : 'validation.signatureRequired'
    )

  if (isVendorRequest) {
    if (!input.hasVendorBankBook) add('vendorBankBook', 'validation.vendorBankBookRequired')
  } else if (needsProfileBankBook(appUser, isVendorRequest, isCorporateCard)) {
    if (!input.hasInlineBankBook) add('bankBook', 'validation.bankBookRequired')
  }
  return errors
}

export function itemsDiffer(originalItems: RequestItem[], validItems: RequestItem[]): boolean {
  if (originalItems.length !== validItems.length) return true
  return validItems.some((curr, i) => {
    const orig = originalItems[i]
    return (
      curr.description !== orig.description ||
      curr.budgetCode !== orig.budgetCode ||
      curr.amount !== orig.amount ||
      (curr.currency || 'KRW') !== (orig.currency || 'KRW') ||
      JSON.stringify(curr.transportDetail) !== JSON.stringify(orig.transportDetail)
    )
  })
}

export function profileRequesterValues(appUser: AppUser | null): Omit<RequesterValues, 'date'> {
  return {
    payee: appUser?.displayName || appUser?.name || '',
    phone: appUser?.phone || '',
    bankName: appUser?.bankName || '',
    bankAccount: appUser?.bankAccount || '',
    committee: appUser?.defaultCommittee || 'operations'
  }
}

/** Local-calendar parse/format so the stored 'YYYY-MM-DD' string round-trips unchanged. */
export function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null
}

export function toIsoDate(date: Date | null): string {
  if (!date) return ''
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${mm}-${dd}`
}

/** Local calendar day, so early-morning KST does not default to yesterday. */
export const todayIsoDate = () => toIsoDate(new Date())
