import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { useTranslation } from 'react-i18next'
import i18n from '../lib/i18n'
import { roleNameValues } from '../lib/roleNames'

const fs = vi.hoisted(() => ({
  next: null as ((snap: { exists: () => boolean; data: () => unknown }) => void) | null,
  error: null as ((err: unknown) => void) | null,
  unsubscribe: vi.fn()
}))
const auth = vi.hoisted(() => ({ user: { uid: 'u1' } as { uid: string } | null }))

vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db: unknown, ...path: string[]) => ({ path: path.join('/') })),
  setDoc: vi.fn(),
  onSnapshot: vi.fn((_ref: unknown, next: never, error: never) => {
    fs.next = next
    fs.error = error
    return fs.unsubscribe
  })
}))
vi.mock('@conference/firebase', () => ({ db: {} }))
vi.mock('./AuthContext', () => ({ useAuth: () => ({ user: auth.user }) }))

import RoleLabelsSync from './RoleLabelsSync'

function Probe() {
  const { t } = useTranslation()
  return (
    <>
      <span data-testid="role">{t('role.finance_prep')}</span>
      <span data-testid="director">
        {t('approval.directorRequired', { amount: '₩600,000', ...roleNameValues(t) })}
      </span>
    </>
  )
}

function snapshot(data: unknown) {
  act(() => fs.next!({ exists: () => data !== undefined, data: () => data }))
}

const role = () => screen.getByTestId('role').textContent

beforeEach(async () => {
  fs.next = null
  fs.error = null
  fs.unsubscribe = vi.fn()
  auth.user = { uid: 'u1' }
  await act(() => i18n.changeLanguage('ko'))
})

describe('RoleLabelsSync', () => {
  it('shows a custom name in its own language only, and follows updates live', async () => {
    render(
      <>
        <RoleLabelsSync />
        <Probe />
      </>
    )
    expect(role()).toBe('준비위 재정(총괄)')

    snapshot({ ko: { finance_prep: '재정 총괄' } })
    expect(role()).toBe('재정 총괄')

    await act(() => i18n.changeLanguage('en'))
    expect(role()).toBe('Logistical Finance (Head)')

    snapshot({ en: { finance_prep: 'Head of Finance' } })
    expect(role()).toBe('Head of Finance')
    await act(() => i18n.changeLanguage('ko'))
    expect(role()).toBe('준비위 재정(총괄)')
  })

  it('restores the default when a name is cleared or blank', () => {
    render(
      <>
        <RoleLabelsSync />
        <Probe />
      </>
    )
    snapshot({ ko: { finance_prep: '재정 총괄' } })
    expect(role()).toBe('재정 총괄')
    snapshot({ ko: {} })
    expect(role()).toBe('준비위 재정(총괄)')
    snapshot({ ko: { finance_prep: '   ' } })
    expect(role()).toBe('준비위 재정(총괄)')
  })

  it('keeps the bundled defaults when the doc is missing or the read is denied', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <>
        <RoleLabelsSync />
        <Probe />
      </>
    )
    snapshot(undefined)
    expect(role()).toBe('준비위 재정(총괄)')
    act(() => fs.error!(new Error('permission-denied')))
    expect(role()).toBe('준비위 재정(총괄)')
    expect(i18n.t('role.label')).toBe('권한')
  })

  it('does not subscribe while signed out, and restores defaults on sign-out', () => {
    const { rerender } = render(
      <>
        <RoleLabelsSync />
        <Probe />
      </>
    )
    snapshot({ ko: { finance_prep: '재정 총괄' } })
    expect(role()).toBe('재정 총괄')

    auth.user = null
    fs.next = null
    rerender(
      <>
        <RoleLabelsSync />
        <Probe />
      </>
    )
    expect(fs.unsubscribe).toHaveBeenCalled()
    expect(fs.next).toBeNull()
    expect(role()).toBe('준비위 재정(총괄)')
  })

  it('carries a renamed role into copy that mentions it', () => {
    render(
      <>
        <RoleLabelsSync />
        <Probe />
      </>
    )
    expect(screen.getByTestId('director').textContent).toContain('대회장')
    snapshot({ ko: { executive: '총회장' } })
    expect(screen.getByTestId('director').textContent).toContain('총회장')
    expect(screen.getByTestId('director').textContent).not.toContain('대회장')
  })
})
