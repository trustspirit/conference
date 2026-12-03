import { describe, it, expect, vi } from 'vitest'
import { createElement, type ReactNode } from 'react'
import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@conference/firebase', () => ({ db: {} }))
vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('firebase/firestore')>()
  return {
    ...actual,
    collection: vi.fn(),
    doc: vi.fn(() => 'docRef'),
    query: vi.fn(),
    where: vi.fn(),
    getDocs: vi.fn(async () => ({ docs: [] })),
    updateDoc: vi.fn(async () => undefined)
  }
})

import { useProjects, useSetProjectVisibility } from './useProjects'
import { getDocs, updateDoc } from 'firebase/firestore'
import type { AppUser } from '../../types'

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(
    QueryClientProvider,
    { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
    children
  )

describe('useProjects for pending users', () => {
  it('returns [] without querying Firestore', async () => {
    const u = { uid: 'u1', systemRole: 'member', assignedProjectCount: 0 } as unknown as AppUser
    const { result } = renderHook(() => useProjects(u), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([])
    expect(getDocs).not.toHaveBeenCalled()
  })
})

describe('useSetProjectVisibility', () => {
  it('writes only the visibility field', async () => {
    const { result } = renderHook(() => useSetProjectVisibility(), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ projectId: 'p1', visibility: 'public' })
    })
    expect(updateDoc).toHaveBeenCalledWith('docRef', { visibility: 'public' })
  })
})
