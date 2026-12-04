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
