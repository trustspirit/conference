import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './ProtectedRoute'

const state = vi.hoisted(() => ({ user: null as { uid: string } | null }))

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: state.user, appUser: null, loading: false })
}))
vi.mock('../contexts/ProjectContext', () => ({
  useProject: () => ({ currentProject: null, loading: false })
}))
vi.mock('../pages/NoProjectsPage', () => ({ default: () => null }))
vi.mock('../pages/AwaitingAssignmentPage', () => ({ default: () => null }))
vi.mock('../hooks/useProjectRole', () => ({
  useProjectRole: () => null,
  effectiveSystemRole: () => 'member'
}))

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/awaiting-assignment"
          element={
            <ProtectedRoute>
              <div>waiting</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>login</div>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('ProtectedRoute on the waiting screen', () => {
  it('sends a signed-out visitor to /login', () => {
    state.user = null
    renderAt('/awaiting-assignment')
    expect(screen.getByText('login')).toBeInTheDocument()
    expect(screen.queryByText('waiting')).toBeNull()
  })

  it('shows the screen to a signed-in user', () => {
    state.user = { uid: 'u1' }
    renderAt('/awaiting-assignment')
    expect(screen.getByText('waiting')).toBeInTheDocument()
  })
})
