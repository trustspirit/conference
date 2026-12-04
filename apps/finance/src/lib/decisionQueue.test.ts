import { describe, it, expect } from 'vitest'
import type { PaymentRequest } from '../types'
import { nextInRun, stageQueue } from './decisionQueue'

const req = (id: string, status: PaymentRequest['status']) =>
  ({
    id,
    status,
    committee: 'operations',
    totalAmount: 10_000,
    requestedBy: { uid: 'someone' }
  }) as PaymentRequest

describe('stageQueue', () => {
  it('keeps one stage even for a role that may both review and approve', () => {
    const open = [req('a', 'pending'), req('b', 'reviewed'), req('c', 'pending')]
    const admin = {
      role: 'admin',
      uid: 'me',
      memberRoles: {},
      threshold: 600_000,
      usdRate: 0
    } as const
    expect(stageQueue('review', open, admin).map((r) => r.id)).toEqual(['a', 'c'])
    expect(stageQueue('approve', open, admin).map((r) => r.id)).toEqual(['b'])
  })
})

describe('nextInRun', () => {
  it('wraps round to earlier ones and skips those already processed', () => {
    expect(nextInRun(['a', 'b', 'c', 'd'], ['a', 'b', 'd'], 'c')).toBe('d')
    expect(nextInRun(['a', 'b', 'c', 'd'], ['a', 'c'], 'c')).toBe('a')
    expect(nextInRun(['a', 'b'], ['b', 'e'], 'b')).toBe('e')
    expect(nextInRun(['a'], ['a'], 'a')).toBeNull()
  })
})
