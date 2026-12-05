import { beforeEach, describe, it, expect, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { useApprovalQueue } from './useApprovalQueue'

const toast = vi.fn()
vi.mock('trust-ui-react', () => ({ useToast: () => ({ toast }) }))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
const LOADED = { data: [], isSuccess: true, isFetching: false }
let openQuery: Record<string, unknown> = LOADED
let status: 'pending' | 'reviewed' = 'pending'
vi.mock('../../hooks/queries/useRequests', () => ({
  useRequestsByStatus: () => openQuery
}))

function Detail() {
  const queue = useApprovalQueue({
    requestId: 'r1',
    status,
    projectId: 'p1',
    decider: { role: 'admin', uid: 'me', memberRoles: {}, threshold: 0, usdRate: 0 },
    backPath: '/admin/requests?status=pending'
  })
  return <button onClick={() => queue.advance('approval.reviewDone')}>decide</button>
}

function List() {
  const { search, state } = useLocation()
  return <p>{`${search} ${JSON.stringify(state)}`}</p>
}

function Next() {
  const { pathname, state } = useLocation()
  return <p>{`${pathname} ${JSON.stringify(state)}`}</p>
}

const app = () => (
  <MemoryRouter initialEntries={['/request/r1']}>
    <Routes>
      <Route path="/request/r1" element={<Detail />} />
      <Route path="/request/:id" element={<Next />} />
      <Route path="/admin/requests" element={<List />} />
    </Routes>
  </MemoryRouter>
)

describe('useApprovalQueue', () => {
  beforeEach(() => {
    toast.mockClear()
    openQuery = LOADED
    status = 'pending'
  })

  it('goes back with a done toast when the stage has nothing left', () => {
    render(app())
    fireEvent.click(screen.getByText('decide'))
    expect(toast).toHaveBeenCalledWith({ variant: 'success', message: 'approval.stageDone.review' })
    expect(screen.getByText('?status=pending {"stageDone":"review"}')).toBeTruthy()
  })

  it('keeps the decided stage while the queue loads and the status moves on', () => {
    openQuery = { data: undefined, isSuccess: false, isFetching: true }
    const { rerender } = render(app())
    fireEvent.click(screen.getByText('decide'))
    expect(toast).not.toHaveBeenCalled()
    status = 'reviewed'
    openQuery = LOADED
    rerender(app())
    expect(toast).toHaveBeenCalledWith({ variant: 'success', message: 'approval.stageDone.review' })
    expect(screen.getByText('?status=pending {"stageDone":"review"}')).toBeTruthy()
  })

  it('skips the captured next when someone else processed it meanwhile', () => {
    vi.useFakeTimers()
    const pending = (id: string) => ({
      id,
      status: 'pending',
      committee: 'operations',
      totalAmount: 1000,
      requestedBy: { uid: 'other' }
    })
    openQuery = { ...LOADED, data: ['r1', 'r2', 'r3'].map(pending) }
    const { rerender } = render(app())
    openQuery = { ...openQuery, isFetching: true }
    rerender(app())
    fireEvent.click(screen.getByText('decide'))
    openQuery = { ...LOADED, data: [pending('r3')] }
    status = 'reviewed'
    rerender(app())
    act(() => vi.advanceTimersByTime(300))
    vi.useRealTimers()
    expect(screen.getByText(/^\/request\/r3 .*"ids":\["r1","r2","r3"\]/)).toBeTruthy()
    expect(toast).toHaveBeenCalledWith({ variant: 'success', message: 'approval.reviewDone' })
  })
})
