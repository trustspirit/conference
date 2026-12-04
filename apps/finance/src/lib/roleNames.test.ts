import { describe, it, expect } from 'vitest'
import type { TFunction } from 'i18next'
import i18n from 'i18next'
import { ROLE_KEYS, applyRoleLabels, defaultRoleName, roleNameValues } from './roleNames'

describe('roleNameValues', () => {
  it('maps every role key to its current role.* name', () => {
    const t = ((key: string) => `<${key}>`) as unknown as TFunction
    const values = roleNameValues(t)
    expect(Object.keys(values).sort()).toEqual([...ROLE_KEYS].sort())
    for (const key of ROLE_KEYS) expect(values[key]).toBe(`<role.${key}>`)
  })
})

describe('defaultRoleName', () => {
  it('returns the bundled name even after a rename', async () => {
    const inst = i18n.createInstance()
    await inst.init({ lng: 'ko', resources: { ko: { translation: {} }, en: { translation: {} } } })
    applyRoleLabels(inst, { ko: { executive: '조직위원장' }, en: { executive: 'Chair' } })
    expect(inst.t('role.executive')).toBe('조직위원장')
    expect(defaultRoleName('ko', 'executive')).toBe('대회장')
    expect(defaultRoleName('en', 'executive')).toBe('Executive')
    expect(defaultRoleName('ko', 'super_admin')).toBe('최고 관리자')
  })
})
