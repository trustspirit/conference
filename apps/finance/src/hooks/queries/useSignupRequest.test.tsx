import { describe, it, expect, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const docs = vi.hoisted(() => ({
  list: [] as Record<string, unknown>[]
}))

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  getDocs: vi.fn(async () => ({ docs: docs.list.map((d) => ({ data: () => d })) })),
  doc: vi.fn(),
  updateDoc: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  serverTimestamp: vi.fn()
}))
vi.mock('@conference/firebase', () => ({ db: {} }))

import { useJoinRequests } from './useSignupRequest'

describe('useJoinRequests', () => {
  it('drops promoted system admins with a stale requestedProjectId', async () => {
    docs.list = [
      { uid: 'a', assignedProjectCount: 0, systemRole: 'member' },
      { uid: 'b', assignedProjectCount: 0, systemRole: 'admin' }
    ]
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useJoinRequests('p1'), { wrapper })
    await waitFor(() => expect(result.current.data).toBeDefined())
    expect(result.current.data?.map((u) => u.uid)).toEqual(['a'])
  })
})
