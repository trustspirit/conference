import { describe, it, expect } from 'vitest'
import { approvalUsdRate, canFinalApproveRequest } from './roles'

describe('canFinalApproveRequest with USD', () => {
  it('lets a basic approver approve USD whose KRW equivalent is within the threshold', () => {
    expect(canFinalApproveRequest('approver_ops', 'operations', 100_000, 600_000, 300, 1_500)).toBe(
      true
    )
  })

  it('reserves USD over the threshold for directors', () => {
    expect(canFinalApproveRequest('approver_ops', 'operations', 100_000, 600_000, 400, 1_500)).toBe(
      false
    )
    expect(
      canFinalApproveRequest('session_director', 'operations', 100_000, 600_000, 400, 1_500)
    ).toBe(true)
  })

  it('reserves USD for directors when the conference has no rate', () => {
    expect(canFinalApproveRequest('approver_ops', 'operations', 0, 600_000, 1, 0)).toBe(false)
  })
})

describe('approvalUsdRate', () => {
  it('uses the conference rate, 0 when unset', () => {
    expect(approvalUsdRate({ usdToKrwRate: 1_400 })).toBe(1_400)
    expect(approvalUsdRate({})).toBe(0)
  })
})
