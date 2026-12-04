import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const fs = vi.hoisted(() => ({
  emit: null as ((snap: { size: number }) => void) | null,
  resolveCount: null as ((n: number) => void) | null,
  unsubscribe: vi.fn()
}))

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  getDocs: vi.fn(),
  getDoc: vi.fn(),
  doc: vi.fn(),
  updateDoc: vi.fn(),
  deleteField: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  getCountFromServer: vi.fn(
    () =>
      new Promise((resolve) => {
        fs.resolveCount = (n) => resolve({ data: () => ({ count: n }) })
      })
  ),
  onSnapshot: vi.fn((_q: unknown, next: (snap: { size: number }) => void) => {
    fs.emit = next
    return fs.unsubscribe
  })
}))
vi.mock('@conference/firebase', () => ({ db: {} }))

import { usePendingSignupCount } from './useUsers'

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

beforeEach(() => {
  fs.emit = null
  fs.resolveCount = null
  fs.unsubscribe = vi.fn()
})

describe('usePendingSignupCount', () => {
  it('follows the live listener', async () => {
    const { result } = renderHook(() => usePendingSignupCount(true), { wrapper })
    expect(result.current.data).toBeUndefined()
    act(() => fs.emit!({ size: 3 }))
    await waitFor(() => expect(result.current.data).toBe(3))
    act(() => fs.emit!({ size: 2 }))
    await waitFor(() => expect(result.current.data).toBe(2))
  })

  it('is not overwritten by an older one-off count that lands late', async () => {
    const { result } = renderHook(() => usePendingSignupCount(true), { wrapper })
    act(() => fs.emit!({ size: 5 }))
    await waitFor(() => expect(result.current.data).toBe(5))
    await act(async () => {
      fs.resolveCount?.(3)
      await new Promise((r) => setTimeout(r, 10))
    })
    expect(result.current.data).toBe(5)
  })

  it('does not listen when disabled', () => {
    const { result } = renderHook(() => usePendingSignupCount(false), { wrapper })
    expect(fs.emit).toBeNull()
    expect(result.current.data).toBeUndefined()
  })
})
