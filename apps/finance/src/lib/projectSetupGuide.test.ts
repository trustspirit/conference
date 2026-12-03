import { describe, it, expect } from 'vitest'
import ko from '../locales/ko.json'
import en from '../locales/en.json'
import { SETUP_GUIDE_ITEMS, guideKey } from './projectSetupGuide'

const PARTS = ['title', 'owner', 'body', 'ask'] as const

function lookup(tree: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>((node, k) => (node as Record<string, unknown> | undefined)?.[k], tree)
}

describe('SETUP_GUIDE_ITEMS', () => {
  it('has unique ids in the spec order', () => {
    const ids = SETUP_GUIDE_ITEMS.map((i) => i.id)
    expect(ids).toEqual([
      'basics',
      'documentNo',
      'budget',
      'usdRate',
      'threshold',
      'warning',
      'perKm',
      'cardTitle',
      'opsBudget',
      'members',
      'visibility'
    ])
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('links to the right pages', () => {
    const to = Object.fromEntries(SETUP_GUIDE_ITEMS.map((i) => [i.id, i.to]))
    expect(to.members).toBe('/admin/users')
    for (const id of ['budget', 'usdRate']) expect(to[id]).toBe('/admin/dashboard')
    expect(to.opsBudget).toBe('/admin/dashboard?tab=opsBudget')
    for (const id of [
      'basics',
      'documentNo',
      'threshold',
      'warning',
      'perKm',
      'cardTitle',
      'visibility'
    ]) {
      expect(to[id]).toBe('/settings')
    }
  })

  it.each([
    ['ko', ko],
    ['en', en]
  ])('has non-empty copy in %s', (_name, tree) => {
    for (const item of SETUP_GUIDE_ITEMS) {
      for (const part of PARTS) {
        const v = lookup(tree, guideKey(item.id, part))
        expect(typeof v === 'string' && v.trim().length > 0, `${item.id}.${part}`).toBe(true)
      }
    }
    for (const k of ['title', 'intro', 'openGuide', 'goToSetting', 'askAi', 'owner']) {
      expect(lookup(tree, `setupGuide.${k}`), k).toBeTruthy()
    }
  })

  it('ko copy states the verified facts', () => {
    const doc = lookup(ko, guideKey('documentNo', 'body')) as string
    expect(doc).toContain('KOR01-6762808-5xxx-YSA2026KOR')
    expect(doc).toContain('관리본부 재정팀')
    const th = lookup(ko, guideKey('threshold', 'body')) as string
    expect(th).toContain('600,000')
    expect(th).toContain('협의')
  })
})
