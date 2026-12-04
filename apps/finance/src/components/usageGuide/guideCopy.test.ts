import { describe, it, expect } from 'vitest'
import type { TFunction } from 'i18next'
import { TABLE_ACTIONS } from '../../lib/usageGuide'
import ko from '../../locales/ko.json'
import en from '../../locales/en.json'
import {
  actionKey,
  directorRequestApprovers,
  directorRoles,
  highAmountApprovers,
  roleList,
  stageLink,
  stageRoles
} from './guideCopy'

const t = ((key: string) =>
  key === 'usageGuide.listSeparator' ? ' · ' : `<${key}>`) as unknown as TFunction

describe('guideCopy', () => {
  it('joins the current role names', () => {
    expect(roleList(t, ['executive', 'admin'])).toBe('<role.executive> · <role.admin>')
  })

  it('derives role lists from the permission code', () => {
    expect(stageRoles('review')).toEqual(['finance_ops', 'finance_prep', 'admin'])
    expect(highAmountApprovers(600000)).toEqual([
      'session_director',
      'logistic_admin',
      'executive',
      'admin'
    ])
    // USD keeps the above band director-only even with the KRW threshold off
    expect(highAmountApprovers(0)).toEqual(highAmountApprovers(600000))
    expect(directorRoles()).toEqual(['session_director', 'logistic_admin'])
    expect(directorRequestApprovers()).toEqual(['executive', 'admin'])
  })

  it('links a stage only to a screen the role can open', () => {
    expect(stageLink('user', 'create')).toBe('/request/new')
    expect(stageLink('user', 'review')).toBeUndefined()
    expect(stageLink('finance_ops', 'review')).toBe('/admin/requests')
    expect(stageLink('finance_ops', 'approve')).toBeUndefined()
    expect(stageLink('approver_ops', 'approve')).toBe('/admin/requests')
    expect(stageLink('executive', 'settle')).toBe('/admin/settlements')
    expect(stageLink('finance_ops', 'settle')).toBeUndefined()
  })

  it('has a ko and en label for every table action', () => {
    for (const action of TABLE_ACTIONS) {
      const key = actionKey(action)
      expect(ko.usageGuide.actions).toHaveProperty(key)
      expect(en.usageGuide.actions).toHaveProperty(key)
    }
  })
})
