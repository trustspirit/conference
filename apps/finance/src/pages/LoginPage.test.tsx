import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import LoginPage from './LoginPage'

const auth = vi.hoisted(() => ({ user: null as unknown, loading: false }))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ko' } })
}))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ ...auth, signInWithGoogle: vi.fn() })
}))
vi.mock('../components/skeletons', () => ({
  PageSkeleton: () => <div data-testid="page-skeleton" />
}))

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/my-requests" element={<div>my requests</div>} />
      </Routes>
    </MemoryRouter>
  )
}

beforeEach(() => {
  auth.user = null
  auth.loading = false
})

describe('LoginPage', () => {
  it('shows the app shell, not the login screen, while the session is restoring', () => {
    auth.loading = true
    renderLogin()
    expect(screen.getByTestId('page-skeleton')).toBeInTheDocument()
    expect(screen.queryByText('auth.googleLogin')).not.toBeInTheDocument()
  })

  it('shows the sign-in button once the visitor is known to be signed out', () => {
    renderLogin()
    expect(screen.getByText('auth.googleLogin')).toBeInTheDocument()
  })

  it('sends a signed-in visitor to their requests', () => {
    auth.user = { uid: 'u1' }
    renderLogin()
    expect(screen.getByText('my requests')).toBeInTheDocument()
  })
})
