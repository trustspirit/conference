import { describe, it, expect } from 'vitest'
import { orderSignupProjects } from './signupProjects'

describe('orderSignupProjects', () => {
  const a = { id: 'a', name: '가' }
  const b = { id: 'b', name: '나' }
  const c = { id: 'c', name: '다' }
  it('puts the default first and sorts the rest by name', () => {
    expect(orderSignupProjects([c, a, b], 'c').map((p) => p.id)).toEqual(['c', 'a', 'b'])
  })
  it('ignores a default that is not in the list', () => {
    expect(orderSignupProjects([b, a], 'h').map((p) => p.id)).toEqual(['a', 'b'])
  })
  it('handles empty list and null default', () => {
    expect(orderSignupProjects([], null)).toEqual([])
    expect(orderSignupProjects([b, a], null).map((p) => p.id)).toEqual(['a', 'b'])
  })
})
