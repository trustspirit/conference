import { describe, it, expect } from 'vitest'
import { isRequestable, orderSignupProjects } from './signupProjects'
import type { Project } from '../types'

const mk = (over: Partial<Project> & { id: string; name: string }): Project =>
  ({ isActive: true, visibility: 'public', ...over }) as unknown as Project

describe('isRequestable', () => {
  it('accepts a public open active project', () => {
    expect(isRequestable(mk({ id: 'a', name: 'A' }))).toBe(true)
  })
  it('rejects hidden, missing visibility, closed, deleted, inactive', () => {
    expect(isRequestable(mk({ id: 'a', name: 'A', visibility: 'hidden' }))).toBe(false)
    expect(isRequestable(mk({ id: 'a', name: 'A', visibility: undefined }))).toBe(false)
    expect(isRequestable(mk({ id: 'a', name: 'A', closedAt: new Date() }))).toBe(false)
    expect(isRequestable(mk({ id: 'a', name: 'A', deletedAt: new Date() }))).toBe(false)
    expect(isRequestable(mk({ id: 'a', name: 'A', isActive: false }))).toBe(false)
  })
})

describe('orderSignupProjects', () => {
  const a = mk({ id: 'a', name: '가' })
  const b = mk({ id: 'b', name: '나' })
  const c = mk({ id: 'c', name: '다' })
  it('puts the default first and sorts the rest by name', () => {
    expect(orderSignupProjects([c, a, b], 'c').map((p) => p.id)).toEqual(['c', 'a', 'b'])
  })
  it('omits a hidden default and non-requestable projects', () => {
    const hidden = mk({ id: 'h', name: '라', visibility: 'hidden' })
    expect(orderSignupProjects([b, hidden, a], 'h').map((p) => p.id)).toEqual(['a', 'b'])
  })
  it('handles empty list and null default', () => {
    expect(orderSignupProjects([], null)).toEqual([])
    expect(orderSignupProjects([b, a], null).map((p) => p.id)).toEqual(['a', 'b'])
  })
})
