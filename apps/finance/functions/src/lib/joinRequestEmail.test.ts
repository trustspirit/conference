import { describe, it, expect } from 'vitest'
import { joinRequestLinkPath, joinRequestSwitchHint } from './joinRequestEmail'

describe('joinRequestEmail', () => {
  it('sends super admins to the super admin users page', () => {
    expect(joinRequestLinkPath(true)).toBe('/super-admin/users')
  })
  it('sends project admins to the admin users page', () => {
    expect(joinRequestLinkPath(false)).toBe('/admin/users')
  })
  it('names the project in the switch hint', () => {
    expect(joinRequestSwitchHint('대회A')).toContain('현재 프로젝트를 대회A로 바꾼 뒤')
  })
})
