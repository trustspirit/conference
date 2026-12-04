import { describe, it, expect, vi, beforeEach } from 'vitest'

const state = vi.hoisted(() => ({
  roleLabels: undefined as Record<string, unknown> | undefined,
  fail: false,
  reads: 0
}))

vi.mock('firebase-admin', () => {
  const firestore = () => ({
    collection: (name: string) => ({
      doc: (id: string) => ({
        get: async () => {
          if (name !== 'config' || id !== 'roleLabels') throw new Error(`unexpected ${name}/${id}`)
          state.reads += 1
          if (state.fail) throw new Error('denied')
          return { exists: state.roleLabels !== undefined, data: () => state.roleLabels }
        }
      })
    })
  })
  return { default: { firestore }, firestore }
})

import { buildSystemPrompt, clearRoleLabelCache } from './promptBuilder'
import type { AiSettings } from './types'

const settings = { refusalMessage: 'no' } as AiSettings

beforeEach(() => {
  state.roleLabels = undefined
  state.fail = false
  state.reads = 0
  clearRoleLabelCache()
})

describe('buildSystemPrompt role names', () => {
  it('uses the default label and no rename block when nothing is customised', async () => {
    const prompt = await buildSystemPrompt(settings, 'executive')
    expect(prompt).toContain(`The current user's role is "대회장".`)
    expect(prompt).not.toContain('[Role Names]')
  })

  it('uses the custom ko name for the user role', async () => {
    state.roleLabels = { ko: { executive: '조직위원장' }, en: {} }
    const prompt = await buildSystemPrompt(settings, 'executive')
    expect(prompt).toContain(`The current user's role is "조직위원장".`)
  })

  it('lists renamed roles and tells the assistant to answer with the custom names', async () => {
    state.roleLabels = {
      ko: { executive: ' 조직위원장 ', finance_ops: '운영 회계', approver_ops: '   ' },
      en: { executive: 'Chair' }
    }
    const prompt = await buildSystemPrompt(settings, 'user')
    expect(prompt).toContain('[Role Names]')
    expect(prompt).toContain('- 대회장 (executive) → 조직위원장 (English: Chair)')
    expect(prompt).toContain('- 운영 재정담당 (finance_ops) → 운영 회계')
    // Blank names fall back to the default, so they are not listed.
    expect(prompt).not.toContain('(approver_ops)')
    expect(prompt).toMatch(/use the custom names/i)
    expect(prompt).toContain(`The current user's role is "일반 사용자".`)
  })

  it('ignores unknown keys and non-string values', async () => {
    state.roleLabels = { ko: { hacker: 'x', executive: 42 } }
    const prompt = await buildSystemPrompt(settings, 'executive')
    expect(prompt).not.toContain('[Role Names]')
    expect(prompt).toContain(`The current user's role is "대회장".`)
  })

  it('falls back to the defaults when the doc cannot be read', async () => {
    state.fail = true
    const prompt = await buildSystemPrompt(settings, 'executive')
    expect(prompt).toContain(`The current user's role is "대회장".`)
  })

  it('caches the doc for a short time', async () => {
    state.roleLabels = { ko: { executive: '조직위원장' } }
    await buildSystemPrompt(settings, 'executive')
    state.roleLabels = { ko: { executive: '다른 이름' } }
    const prompt = await buildSystemPrompt(settings, 'executive')
    expect(state.reads).toBe(1)
    expect(prompt).toContain('조직위원장')

    vi.useFakeTimers()
    try {
      vi.setSystemTime(Date.now() + 61_000)
      const later = await buildSystemPrompt(settings, 'executive')
      expect(later).toContain('다른 이름')
      expect(state.reads).toBe(2)
    } finally {
      vi.useRealTimers()
    }
  })
})
