import { describe, it, expect, vi, afterEach } from 'vitest'
import type { TFunction } from 'i18next'
import type { AppUser, RequestItem } from '../../types'
import {
  isOnlyCarTransport,
  itemsDiffer,
  todayIsoDate,
  validateRequestForm
} from './requestFormModel'

const t = ((key: string) => key) as unknown as TFunction

const appUser = {
  signature: 'sig',
  bankBookUrl: 'https://x/bank'
} as AppUser

const values = {
  payee: 'Kim',
  phone: '010-1234-5678',
  bankName: 'KB',
  bankAccount: '123',
  date: '2026-12-03',
  committee: 'operations' as const
}

const item: RequestItem = { description: 'lunch', budgetCode: 5200, amount: 1000 }

const base = {
  values,
  items: [item],
  isVendorRequest: false,
  isCorporateCard: false,
  hasReceipts: true,
  appUser,
  inlineSignature: '',
  hasInlineBankBook: false,
  hasVendorBankBook: false
}

describe('validateRequestForm', () => {
  it('passes a complete regular request', () => {
    expect(validateRequestForm(base, t)).toEqual([])
  })

  it('keeps the original message order and tags each field', () => {
    const errors = validateRequestForm(
      {
        ...base,
        values: { ...values, payee: ' ', phone: '', bankName: '', bankAccount: '', date: '' },
        items: [{ description: '', budgetCode: 0, amount: 0 }],
        hasReceipts: false,
        appUser: { ...appUser, signature: '', bankBookUrl: '' }
      },
      t
    )
    expect(errors.map((e) => [e.field, e.message])).toEqual([
      ['payee', 'validation.payeeRequired'],
      ['phone', 'validation.phoneRequired'],
      ['bankName', 'validation.bankRequired'],
      ['bankAccount', 'validation.bankAccountRequired'],
      ['date', 'validation.dateRequired'],
      ['items', 'validation.itemsRequired'],
      ['receipts', 'validation.receiptsRequired'],
      ['signature', 'validation.signatureRequired'],
      ['bankBook', 'validation.bankBookRequired']
    ])
  })

  it('points item errors at the row in the unfiltered list', () => {
    const errors = validateRequestForm(
      {
        ...base,
        items: [
          { description: '', budgetCode: 0, amount: 0 },
          { description: 'taxi', budgetCode: 0, amount: 500 }
        ]
      },
      t
    )
    expect(errors).toEqual([
      { field: 'items', message: 'validation.budgetCodeRequired', itemIndex: 1 }
    ])
  })

  it('skips bank fields for corporate cards and requires a vendor bank book for vendors', () => {
    expect(
      validateRequestForm(
        { ...base, isCorporateCard: true, values: { ...values, bankName: '', bankAccount: '' } },
        t
      )
    ).toEqual([])
    expect(validateRequestForm({ ...base, isVendorRequest: true }, t)).toEqual([
      { field: 'vendorBankBook', message: 'validation.vendorBankBookRequired' }
    ])
  })

  it('ignores an inline signature on vendor requests', () => {
    const errors = validateRequestForm(
      {
        ...base,
        isVendorRequest: true,
        hasVendorBankBook: true,
        inlineSignature: 'drawn',
        appUser: { ...appUser, signature: '' }
      },
      t
    )
    expect(errors).toEqual([{ field: 'signature', message: 'validation.vendorSignatureRequired' }])
  })

  it('flags a partially filled row instead of dropping it, but ignores a blank one', () => {
    const blank = { description: '', budgetCode: 0, amount: 0 }
    const errorsFor = (partial: RequestItem) =>
      validateRequestForm({ ...base, items: [item, blank, partial] }, t)
    expect(errorsFor({ description: '', budgetCode: 5200, amount: 3000 })).toEqual([
      { field: 'items', message: 'validation.itemIncomplete', itemIndex: 2 }
    ])
    expect(errorsFor({ description: 'taxi', budgetCode: 0, amount: 0 })).toEqual([
      { field: 'items', message: 'validation.itemIncomplete', itemIndex: 2 }
    ])
    expect(validateRequestForm({ ...base, items: [item, blank] }, t)).toEqual([])
  })

  it('does not require receipts when only car transport is claimed', () => {
    const car: RequestItem = {
      description: 'drive',
      budgetCode: 5110,
      amount: 5000,
      transportDetail: {
        transportType: 'car',
        tripType: 'round',
        departure: 'A',
        destination: 'B',
        distanceKm: 10
      }
    }
    expect(isOnlyCarTransport([car])).toBe(true)
    expect(validateRequestForm({ ...base, items: [car], hasReceipts: false }, t)).toEqual([])
  })
})

describe('itemsDiffer', () => {
  it('treats a missing currency as KRW', () => {
    expect(itemsDiffer([item], [{ ...item, currency: 'KRW' }])).toBe(false)
    expect(itemsDiffer([item], [{ ...item, amount: 2000 }])).toBe(true)
    expect(itemsDiffer([item], [])).toBe(true)
  })
})

describe('todayIsoDate', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('uses the local calendar day', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 7, 18, 0, 30))
    expect(todayIsoDate()).toBe('2026-08-18')
  })
})
