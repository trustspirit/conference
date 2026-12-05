import { describe, it, expect } from 'vitest'
import type { TFunction } from 'i18next'
import { GUIDE_ROLES, SYSTEM_GUIDE_ROLES, TABLE_ACTIONS, roleScreens } from '../../lib/usageGuide'
import ko from '../../locales/ko.json'
import en from '../../locales/en.json'
import {
  actionKey,
  approveLimitText,
  bandLabels,
  directorRequestApprovers,
  directorRoles,
  highAmountApprovers,
  roleList,
  sharedNames,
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

  it('has ko and en copy for every screen detail of every role', () => {
    for (const role of [...GUIDE_ROLES, ...SYSTEM_GUIDE_ROLES]) {
      for (const screen of roleScreens(role)) {
        for (const detail of screen.details) {
          for (const dict of [ko, en]) {
            const screens = dict.usageGuide.screens as Record<string, Record<string, string>>
            expect(screens[screen.id]?.[detail], `${role} ${screen.id}.${detail}`).toBeTruthy()
          }
        }
      }
    }
  })

  it('drops the amount band when the threshold is off, keeping the USD rule', () => {
    expect(approveLimitText(t, 600000)).toBe('<usageGuide.approveLimit>')
    expect(approveLimitText(t, 0)).toBe('<usageGuide.approveNoLimit>')
    expect(bandLabels(t, 0)).toEqual({
      below: '<usageGuide.bandNoLimit>',
      above: '<usageGuide.bandUsdNoRate>'
    })
    expect(bandLabels(t, 600000).above).toBe('<usageGuide.bandAbove>')
  })

  it('has a ko and en label for every table action', () => {
    for (const action of TABLE_ACTIONS) {
      const key = actionKey(action)
      expect(ko.usageGuide.actions).toHaveProperty(key)
      expect(en.usageGuide.actions).toHaveProperty(key)
    }
  })

  it('provides every name the stage steps interpolate, so menu names follow nav.*', () => {
    const provided = new Set(['limitRule', ...Object.keys(sharedNames(t))])
    for (const dict of [ko, en]) {
      for (const stage of Object.values(dict.usageGuide.stages)) {
        for (const [, name] of stage.steps.matchAll(/\{\{(\w+)\}\}/g)) {
          expect(provided, name).toContain(name)
        }
      }
    }
    expect(sharedNames(t).adminRequests).toBe('<nav.adminRequests>')
  })
})
