import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './ProtectedRoute'

const state = vi.hoisted(() => ({
  user: null as { uid: string } | null,
  appUser: null as { uid: string; assignedProjectCount?: number } | null,
  loading: false,
  project: null as { id: string } | null,
  role: null as string | null
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ko' } })
}))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: state.user, appUser: state.appUser, loading: state.loading })
}))
vi.mock('../contexts/ProjectContext', () => ({
  useProject: () => ({ currentProject: state.project, loading: false })
}))
vi.mock('../pages/NoProjectsPage', () => ({ default: () => null }))
vi.mock('../pages/AwaitingAssignmentPage', () => ({ default: () => null }))
vi.mock('../hooks/useProjectRole', () => ({
  useProjectRole: () => state.role,
  effectiveSystemRole: () => 'member'
}))

beforeEach(() => {
  state.user = null
  state.appUser = null
  state.loading = false
  state.project = null
  state.role = null
})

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

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <div>home</div>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute requiredRoles={['admin']}>
              <div>dashboard</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>login</div>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('ProtectedRoute on the main page', () => {
  it('sends a signed-out visitor from / to /login', () => {
    renderApp('/')
    expect(screen.getByText('login')).toBeInTheDocument()
    expect(screen.queryByText('home')).toBeNull()
  })

  it('shows the main page skeleton, not the login screen, while the session restores', () => {
    state.loading = true
    renderApp('/')
    expect(screen.getByTestId('home-skeleton')).toBeInTheDocument()
    expect(screen.queryByText('login')).toBeNull()
    expect(screen.queryByText('home')).toBeNull()
  })

  it('shows the main page to a signed-in user', () => {
    state.user = { uid: 'u1' }
    renderApp('/')
    expect(screen.getByText('home')).toBeInTheDocument()
  })

  it('sends a user without the role for a page to the main page', () => {
    state.user = { uid: 'u1' }
    state.appUser = { uid: 'u1', assignedProjectCount: 1 }
    state.project = { id: 'p1' }
    state.role = 'user'
    renderApp('/admin/dashboard')
    expect(screen.getByText('home')).toBeInTheDocument()
    expect(screen.queryByText('dashboard')).toBeNull()
  })
})
