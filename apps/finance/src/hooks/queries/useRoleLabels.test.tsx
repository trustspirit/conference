import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const fs = vi.hoisted(() => ({
  next: null as ((snap: { exists: () => boolean; data: () => unknown }) => void) | null,
  error: null as ((err: unknown) => void) | null,
  unsubscribe: vi.fn(),
  setDoc: vi.fn()
}))

vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db: unknown, ...path: string[]) => ({ path: path.join('/') })),
  setDoc: fs.setDoc,
  onSnapshot: vi.fn((_ref: unknown, next: never, error: never) => {
    fs.next = next
    fs.error = error
    return fs.unsubscribe
  })
}))
vi.mock('@conference/firebase', () => ({ db: {} }))

import { ROLE_KEYS, useRoleLabels, useSaveRoleLabels } from './useRoleLabels'

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

beforeEach(() => {
  fs.next = null
  fs.error = null
  fs.unsubscribe = vi.fn()
  fs.setDoc.mockReset()
  fs.setDoc.mockResolvedValue(undefined)
})

describe('ROLE_KEYS', () => {
  it('lists the nine project roles and super_admin', () => {
    expect(ROLE_KEYS).toEqual([
      'user',
      'finance_ops',
      'finance_prep',
      'approver_ops',
      'approver_prep',
      'session_director',
      'logistic_admin',
      'executive',
      'admin',
      'super_admin'
    ])
  })
})

describe('useRoleLabels', () => {
  it('is loading until the first snapshot, then follows the doc live', async () => {
    const { result } = renderHook(() => useRoleLabels())
    expect(result.current).toEqual({ data: undefined, isLoading: true })
    act(() => fs.next!({ exists: () => true, data: () => ({ ko: { admin: '총무' } }) }))
    await waitFor(() => expect(result.current.data).toEqual({ ko: { admin: '총무' } }))
    expect(result.current.isLoading).toBe(false)
    act(() => fs.next!({ exists: () => true, data: () => ({ ko: {} }) }))
    await waitFor(() => expect(result.current.data).toEqual({ ko: {} }))
  })

  it('treats a missing doc as empty', async () => {
    const { result } = renderHook(() => useRoleLabels())
    act(() => fs.next!({ exists: () => false, data: () => undefined }))
    await waitFor(() => expect(result.current.data).toEqual({}))
  })

  it('treats a permission error as empty without throwing', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useRoleLabels())
    act(() => fs.error!({ code: 'permission-denied' }))
    await waitFor(() => expect(result.current).toEqual({ data: {}, isLoading: false }))
    spy.mockRestore()
  })

  it('unsubscribes on unmount', () => {
    const { unmount } = renderHook(() => useRoleLabels())
    unmount()
    expect(fs.unsubscribe).toHaveBeenCalled()
  })
})

describe('useSaveRoleLabels', () => {
  it('writes the whole doc with trimmed values, dropping empty ones', async () => {
    const { result } = renderHook(() => useSaveRoleLabels(), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({
        ko: { admin: '  총무  ', user: '   ', executive: '' },
        en: { admin: 'Lead' }
      })
    })
    expect(fs.setDoc).toHaveBeenCalledWith(
      { path: 'config/roleLabels' },
      { ko: { admin: '총무' }, en: { admin: 'Lead' } }
    )
  })
})
