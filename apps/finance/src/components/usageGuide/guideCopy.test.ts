import { describe, it, expect } from 'vitest'
import type { TFunction } from 'i18next'
import type { ProjectRole } from '../../types'
import { can } from '../../lib/permissions'
import { canOpenRoute } from '../../lib/roles'
import { GUIDE_ROLES, TABLE_ACTIONS, roleTools } from '../../lib/usageGuide'
import ko from '../../locales/ko.json'
import en from '../../locales/en.json'
import {
  actionKey,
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

  it('only links tools to screens the role can open', () => {
    const routeFor: Record<string, (r: ProjectRole) => boolean> = {
      '/admin/dashboard': (r) => canOpenRoute(r, 'dashboard'),
      '/admin/dashboard?tab=opsBudget': (r) =>
        canOpenRoute(r, 'dashboard') && can(r, 'opsBudget.access'),
      '/admin/receipts': (r) => canOpenRoute(r, 'receipts'),
      '/admin/users': (r) => canOpenRoute(r, 'users'),
      '/admin/settlements': (r) => canOpenRoute(r, 'settlements'),
      // SettingsPage lets the conference admin in
      '/settings': (r) => can(r, 'project.editSettings'),
      '/profile': () => true
    }
    for (const role of GUIDE_ROLES) {
      for (const tool of roleTools(role)) {
        if (!tool.to) continue
        expect(routeFor[tool.to], tool.to).toBeDefined()
        expect(routeFor[tool.to](role), `${role} ${tool.to}`).toBe(true)
      }
    }
  })

  it('has a ko and en label for every table action', () => {
    for (const action of TABLE_ACTIONS) {
      const key = actionKey(action)
      expect(ko.usageGuide.actions).toHaveProperty(key)
      expect(en.usageGuide.actions).toHaveProperty(key)
    }
  })

  it('provides every name the stage steps interpolate, so menu names follow nav.*', () => {
    const provided = new Set(['amount', 'highApprovers', ...Object.keys(sharedNames(t))])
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
