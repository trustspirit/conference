import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AwaitingAssignmentRoute from './AwaitingAssignmentRoute'

const state = vi.hoisted(() => ({ appUser: null as Record<string, unknown> | null }))

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ appUser: state.appUser })
}))

const pendingUser = { uid: 'u1', systemRole: 'member', assignedProjectCount: 0 }

function app() {
  return (
    <MemoryRouter initialEntries={['/awaiting-assignment']}>
      <Routes>
        <Route
          path="/awaiting-assignment"
          element={
            <AwaitingAssignmentRoute>
              <div>waiting</div>
            </AwaitingAssignmentRoute>
          }
        />
        <Route path="/my-requests" element={<div>my-requests</div>} />
      </Routes>
    </MemoryRouter>
  )
}

beforeEach(() => {
  state.appUser = pendingUser
})

describe('AwaitingAssignmentRoute', () => {
  it('keeps a pending user on the waiting screen', () => {
    render(app())
    expect(screen.getByText('waiting')).toBeInTheDocument()
  })

  it('moves the user on once a project is assigned', () => {
    const { rerender } = render(app())
    expect(screen.getByText('waiting')).toBeInTheDocument()
    state.appUser = { ...pendingUser, assignedProjectCount: 1 }
    rerender(app())
    expect(screen.getByText('my-requests')).toBeInTheDocument()
    expect(screen.queryByText('waiting')).toBeNull()
  })

  it('sends an admin without projects on (the assignment guard takes it from there)', () => {
    state.appUser = { ...pendingUser, systemRole: 'admin' }
    render(app())
    expect(screen.getByText('my-requests')).toBeInTheDocument()
  })

  it('waits for the user doc before deciding', () => {
    state.appUser = null
    render(app())
    expect(screen.getByText('waiting')).toBeInTheDocument()
  })
})
