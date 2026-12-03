import { describe, it, expect } from 'vitest'
import { groupByBatch } from './groupByBatch'
import type { Settlement } from '../../types'

const doc = (over: Partial<Settlement>): Settlement =>
  ({
    id: 'x',
    batchId: 'b1',
    payee: 'Kim',
    committee: 'operations',
    totalAmount: 1000,
    requestIds: ['r1'],
    items: [],
    receipts: [],
    ...over
  }) as unknown as Settlement

describe('groupByBatch', () => {
  it('counts a doc that appears on two overlapping pages only once', () => {
    const a = doc({ id: 'a', payee: 'Kim', requestIds: ['r1'] })
    const b = doc({ id: 'b', payee: 'Lee', requestIds: ['r2'], totalAmount: 500 })
    const [group] = groupByBatch([a, b, b])
    expect(group.totalAmount).toBe(1500)
    expect(group.payees).toEqual(['Kim', 'Lee'])
    expect(group.totalRequests).toBe(2)
  })

  it('counts a request shared by KRW and USD docs once', () => {
    const krw = doc({ id: 'k', requestIds: ['r1'] })
    const usd = doc({ id: 'u', requestIds: ['r1'], totalAmount: 0, totalAmountUsd: 20 })
    const [group] = groupByBatch([krw, usd])
    expect(group.totalRequests).toBe(1)
    expect(group.totalAmountUsd).toBe(20)
  })

  it('treats a legacy doc without batchId as its own batch', () => {
    const groups = groupByBatch([doc({ id: 'old', batchId: '' }), doc({ id: 'new' })])
    expect(groups.map((g) => g.batchId)).toEqual(['old', 'b1'])
  })
})
