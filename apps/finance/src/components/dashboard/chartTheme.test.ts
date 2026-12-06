import { describe, expect, it } from 'vitest'
import { formatCompactAmount } from './chartTheme'

describe('formatCompactAmount', () => {
  it('uses 만/억 for Korean', () => {
    expect(formatCompactAmount(5000, 'ko')).toBe('5,000')
    expect(formatCompactAmount(100000, 'ko')).toBe('10만')
    expect(formatCompactAmount(100000000, 'ko')).toBe('1억')
    expect(formatCompactAmount(150000000, 'ko')).toBe('1.5억')
  })

  it('uses k/M/B for English', () => {
    expect(formatCompactAmount(500, 'en')).toBe('500')
    expect(formatCompactAmount(100000, 'en')).toBe('100k')
    expect(formatCompactAmount(1500000, 'en')).toBe('1.5M')
    expect(formatCompactAmount(100000000, 'en')).toBe('100M')
    expect(formatCompactAmount(2000000000, 'en')).toBe('2B')
  })
})
