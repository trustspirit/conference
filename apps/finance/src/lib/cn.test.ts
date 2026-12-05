import { describe, expect, it } from 'vitest'
import { cn } from './cn'

describe('cn', () => {
  it('drops falsy conditions', () => {
    const active = false
    expect(cn('a', active && 'b', undefined, { c: true, d: false })).toBe('a c')
  })

  it('lets a later finance color override an earlier one in the same group', () => {
    expect(cn('text-sm text-finance-muted', 'text-finance-danger')).toBe(
      'text-sm text-finance-danger'
    )
    expect(cn('border-finance-border', 'border-finance-border-soft')).toBe(
      'border-finance-border-soft'
    )
  })

  it('lets a later padding override an earlier one', () => {
    expect(cn('px-3 py-2', 'px-1')).toBe('py-2 px-1')
  })
})
