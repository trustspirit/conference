import { describe, it, expect } from 'vitest'
import { compareRequests, type RequestSortKey, type SortDir } from './requestSort'
import type { RequestStatus } from '../types'

const req = (
  id: string,
  o: {
    status?: RequestStatus
    totalAmount?: number
    totalAmountUsd?: number
    createdAt?: number
    date?: string
    payee?: string
  } = {}
) => ({
  id,
  status: o.status ?? 'pending',
  totalAmount: o.totalAmount ?? 0,
  totalAmountUsd: o.totalAmountUsd,
  createdAt: new Date(o.createdAt ?? 0),
  date: o.date ?? '2026-08-01',
  payee: o.payee ?? 'a'
})

const order = (rows: ReturnType<typeof req>[], key: RequestSortKey, dir: SortDir, usdRate = 0) =>
  [...rows].sort(compareRequests(key, dir, usdRate)).map((r) => r.id)

describe('compareRequests', () => {
  it('orders status by workflow, rejected kinds together, ties newest first', () => {
    const rows = [
      req('cancelled', { status: 'cancelled' }),
      req('force', { status: 'force_rejected', createdAt: 2 }),
      req('settled', { status: 'settled' }),
      req('rejected', { status: 'rejected', createdAt: 1 }),
      req('approved', { status: 'approved' }),
      req('reviewed', { status: 'reviewed' }),
      req('pending', { status: 'pending' })
    ]
    expect(order(rows, 'status', 'asc')).toEqual([
      'pending',
      'reviewed',
      'approved',
      'settled',
      'force',
      'rejected',
      'cancelled'
    ])
    expect(order(rows, 'status', 'desc')).toEqual([
      'cancelled',
      'force',
      'rejected',
      'settled',
      'approved',
      'reviewed',
      'pending'
    ])
  })

  it('ranks amounts by KRW equivalent at the rate', () => {
    const rows = [
      req('krw', { totalAmount: 100_000 }),
      req('usd', { totalAmountUsd: 100 }),
      req('mixed', { totalAmount: 10_000, totalAmountUsd: 50 })
    ]
    expect(order(rows, 'totalAmount', 'asc', 1400)).toEqual(['mixed', 'krw', 'usd'])
    expect(order(rows, 'totalAmount', 'desc', 1400)).toEqual(['usd', 'krw', 'mixed'])
  })

  it('puts USD-only rows without a rate last in both directions, by USD among themselves', () => {
    const rows = [
      req('usd50', { totalAmountUsd: 50 }),
      req('krw1', { totalAmount: 1_000 }),
      req('usd90', { totalAmountUsd: 90 }),
      req('krw2', { totalAmount: 2_000 })
    ]
    expect(order(rows, 'totalAmount', 'asc')).toEqual(['krw1', 'krw2', 'usd50', 'usd90'])
    expect(order(rows, 'totalAmount', 'desc')).toEqual(['krw2', 'krw1', 'usd90', 'usd50'])
  })

  it('breaks amount ties newest first', () => {
    const rows = [
      req('old', { totalAmount: 5, createdAt: 1 }),
      req('new', { totalAmount: 5, createdAt: 2 })
    ]
    expect(order(rows, 'totalAmount', 'asc')).toEqual(['new', 'old'])
  })

  it('orders date and payee with createdAt ties in the same direction', () => {
    const rows = [
      req('b', { date: '2026-08-02' }),
      req('a1', { date: '2026-08-01', createdAt: 1 }),
      req('a2', { date: '2026-08-01', createdAt: 2 })
    ]
    expect(order(rows, 'date', 'asc')).toEqual(['a1', 'a2', 'b'])
    expect(order(rows, 'date', 'desc')).toEqual(['b', 'a2', 'a1'])
    expect(order([req('x', { payee: '나' }), req('y', { payee: '가' })], 'payee', 'asc')).toEqual([
      'y',
      'x'
    ])
  })
})
