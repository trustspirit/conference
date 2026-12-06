import { describe, it, expect } from 'vitest'
import { collectBankBooks, needsIndividualForms, uniquePayees } from './settlementReportModel'
import type { AppUser, PaymentRequest, Settlement } from '../types'

const settlement = (id: string, payee: string, extra: Partial<Settlement> = {}) =>
  ({ payee, bankAccount: `acct-${payee}`, requestIds: [id], ...extra }) as Settlement
const request = (id: string, extra: Partial<PaymentRequest> = {}) =>
  ({ id, requestedBy: { uid: 'staff' }, ...extra }) as PaymentRequest
const users = new Map([['staff', { bankBookUrl: 'staff.png' } as AppUser]])

describe('collectBankBooks', () => {
  it('gives each vendor its own copy, never the requester profile', () => {
    const books = collectBankBooks(
      [settlement('r1', 'Vendor A'), settlement('r2', 'Vendor B')],
      [
        request('r1', { isVendorRequest: true, vendorBankBookUrl: 'a.png' }),
        request('r2', { isVendorRequest: true })
      ],
      users
    )
    expect(books.map((b) => b.url)).toEqual(['a.png'])
  })

  it('shows one copy per payee account and falls back to the profile', () => {
    const books = collectBankBooks(
      [settlement('r1', 'Kim'), settlement('r2', 'Kim')],
      [request('r1'), request('r2')],
      users
    )
    expect(books).toEqual([{ key: 'Kim-acct-Kim', payee: 'Kim', url: 'staff.png' }])
  })
})

describe('uniquePayees', () => {
  it('keeps namesakes apart by requester and account', () => {
    const settlements = [
      settlement('r1', 'Kim'),
      settlement('r2', 'Kim'),
      settlement('r3', 'Kim', { bankAccount: 'other' })
    ]
    const requests = [
      request('r1'),
      request('r2', { requestedBy: { uid: 'other' } as PaymentRequest['requestedBy'] }),
      request('r3')
    ]
    expect(uniquePayees(settlements, requests)).toEqual(['Kim', 'Kim', 'Kim'])
    expect(needsIndividualForms(settlements, requests)).toBe(true)
  })

  it('merges settlements of the same requester and account', () => {
    expect(
      uniquePayees(
        [settlement('r1', 'Kim'), settlement('r2', 'Kim')],
        [request('r1'), request('r2')]
      )
    ).toEqual(['Kim'])
  })
})
