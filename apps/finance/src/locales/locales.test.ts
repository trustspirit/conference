import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import ko from './ko.json'
import en from './en.json'

// Every literal t('a.b') key in the app must exist in both locales, or the
// screen shows the raw key.
const SRC = join(__dirname, '..')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

function has(dict: unknown, key: string): boolean {
  let node = dict
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null || !(part in node)) return false
    node = (node as Record<string, unknown>)[part]
  }
  return true
}

const keys = new Set<string>()
for (const file of sourceFiles(SRC)) {
  for (const m of readFileSync(file, 'utf8').matchAll(
    /\bt\(\s*'([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)'/g
  )) {
    keys.add(m[1])
  }
}

describe('locales', () => {
  it('finds the keys it checks', () => {
    expect(keys.size).toBeGreaterThan(200)
  })

  it.each([
    ['ko', ko],
    ['en', en]
  ])('%s has every key the app uses', (_lang, dict) => {
    const missing = [...keys].filter((k) => !has(dict, k) && !has(dict, `${k}_one`))
    expect(missing).toEqual([])
  })
})

// Role names are renamable, so copy interpolates them ({{admin}} …). A call
// site that forgets to pass roleNameValues(t) would show the raw placeholder.
const ROLE_PLACEHOLDER =
  /\{\{(user|finance_ops|finance_prep|approver_ops|approver_prep|session_director|logistic_admin|executive|admin|super_admin)\}\}/g

function strings(dict: unknown, prefix = ''): [string, string][] {
  if (typeof dict === 'string') return [[prefix, dict]]
  if (typeof dict !== 'object' || dict === null) return []
  return Object.entries(dict).flatMap(([k, v]) => strings(v, prefix ? `${prefix}.${k}` : k))
}

function rolePlaceholders(dict: unknown): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const [key, value] of strings(dict)) {
    const found = [...value.matchAll(ROLE_PLACEHOLDER)].map((m) => m[1]).sort()
    if (found.length) out.set(key, [...new Set(found)])
  }
  return out
}

/** Source of the call whose `t(` starts at `start`, up to its closing paren. */
function callText(text: string, start: number): string {
  let depth = 0
  for (let i = start; i < text.length; i++) {
    if (text[i] === '(') depth++
    else if (text[i] === ')' && --depth === 0) return text.slice(start, i + 1)
  }
  return text.slice(start)
}

describe('role name placeholders', () => {
  const koRoles = rolePlaceholders(ko)

  it('are the same in both languages', () => {
    expect(rolePlaceholders(en)).toEqual(koRoles)
  })

  it('are filled at every literal call site', () => {
    const unfilled: string[] = []
    for (const file of sourceFiles(SRC)) {
      const text = readFileSync(file, 'utf8')
      for (const m of text.matchAll(/\bt\(\s*'([A-Za-z0-9_.]+)'/g)) {
        if (koRoles.has(m[1]) && !callText(text, m.index).includes('roleNameValues')) {
          unfilled.push(`${file.slice(SRC.length)}: ${m[1]}`)
        }
      }
    }
    expect(unfilled).toEqual([])
  })
})
