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
})
