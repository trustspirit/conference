import { describe, it, expect } from 'vitest'
import { getRequestPermissions, type RequestPermissionInput } from './requestPermissions'
import type { PaymentRequest } from '../../types'

function input(
  overrides: Partial<RequestPermissionInput> = {},
  request: Partial<PaymentRequest> = {}
): RequestPermissionInput {
  return {
    role: 'admin',
    isSelf: false,
    isDirectorRequest: false,
    isSuperAdmin: false,
    frozen: false,
    threshold: 600000,
    usdRate: 0,
    ...overrides,
    request: {
      status: 'pending',
      committee: 'operations',
      totalAmount: 100000,
      totalAmountUsd: 0,
      ...request
    } as PaymentRequest
  }
}

describe('getRequestPermissions', () => {
  it('lets a committee reviewer review or reject a pending request', () => {
    const p = getRequestPermissions(input({ role: 'finance_ops' }))
    expect(p).toMatchObject({ canReview: true, canReject: true, canApprove: false })
  })

  it('never lets anyone act on their own request', () => {
    const p = getRequestPermissions(input({ isSelf: true }))
    expect(p).toMatchObject({ canReview: false, canReject: false })
  })

  it('blocks approval above the director threshold but still allows rejection', () => {
    const p = getRequestPermissions(
      input({ role: 'approver_ops' }, { status: 'reviewed', totalAmount: 700000 })
    )
    expect(p).toMatchObject({ canApprove: false, canReject: true })
  })

  it('judges USD by the conference rate', () => {
    const reviewedUsd = { status: 'reviewed', totalAmountUsd: 10 } as const
    expect(getRequestPermissions(input({ role: 'approver_ops' }, reviewedUsd)).canApprove).toBe(
      false
    )
    expect(
      getRequestPermissions(input({ role: 'approver_ops', usdRate: 1400 }, reviewedUsd)).canApprove
    ).toBe(true)
  })

  it('reserves director-filed requests for executives and admins', () => {
    const approver = getRequestPermissions(
      input({ role: 'session_director', isDirectorRequest: true }, { status: 'reviewed' })
    )
    const executive = getRequestPermissions(
      input({ role: 'executive', isDirectorRequest: true }, { status: 'reviewed' })
    )
    expect(approver).toMatchObject({ canApprove: false, canReject: false })
    expect(executive).toMatchObject({ canApprove: true, canReject: true })
  })

  it('offers rollback only to super admins and force-reject to finance_prep/admin on approved', () => {
    const superAdmin = getRequestPermissions(input({ isSuperAdmin: true }, { status: 'approved' }))
    const prep = getRequestPermissions(input({ role: 'finance_prep' }, { status: 'approved' }))
    expect(superAdmin).toMatchObject({ canRollback: true, canForceReject: true })
    expect(prep).toMatchObject({ canRollback: false, canForceReject: true })
  })

  it('freezes every workflow action on a closed project but keeps super-admin delete', () => {
    const p = getRequestPermissions(input({ frozen: true, isSuperAdmin: true }))
    expect(p).toMatchObject({
      canReview: false,
      canReject: false,
      canSplit: false,
      canDelete: true
    })
  })

  it('does not offer a split for corporate-card or vendor requests', () => {
    expect(getRequestPermissions(input({}, { isCorporateCard: true })).canSplit).toBe(false)
    expect(getRequestPermissions(input({}, { isVendorRequest: true })).canSplit).toBe(false)
    expect(getRequestPermissions(input()).canSplit).toBe(true)
  })
})
