import { describe, it, expect } from 'vitest'
import type { TFunction } from 'i18next'
import { ROLE_KEYS, roleNameValues } from './roleNames'

describe('roleNameValues', () => {
  it('maps every role key to its current role.* name', () => {
    const t = ((key: string) => `<${key}>`) as unknown as TFunction
    const values = roleNameValues(t)
    expect(Object.keys(values).sort()).toEqual([...ROLE_KEYS].sort())
    for (const key of ROLE_KEYS) expect(values[key]).toBe(`<role.${key}>`)
  })
})
