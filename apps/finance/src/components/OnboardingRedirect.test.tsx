import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import OnboardingRedirect from './OnboardingRedirect'

const state = vi.hoisted(() => ({
  user: null as { uid: string } | null,
  appUser: null as Record<string, unknown> | null,
  userDocError: false,
  retryUserDoc: vi.fn()
}))

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => state
}))
vi.mock('./SessionCheck', () => ({ default: () => <div>checking</div> }))

const newUser = { uid: 'u1', displayName: '', systemRole: 'member', assignedProjectCount: 0 }
const doneUser = {
  uid: 'u1',
  displayName: 'Ann',
  consentAgreedAt: '2026-01-01',
  bankName: 'B',
  bankAccount: '1',
  bankBookPath: 'p',
  signature: 's',
  systemRole: 'member',
  assignedProjectCount: 1
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="*"
          element={
            <OnboardingRedirect>
              <div>page</div>
            </OnboardingRedirect>
          }
        />
        <Route path="/welcome" element={<div>welcome</div>} />
      </Routes>
    </MemoryRouter>
  )
}

beforeEach(() => {
  state.user = { uid: 'u1' }
  state.appUser = newUser
  state.userDocError = false
})

describe('OnboardingRedirect', () => {
  it('sends a user who still has to set up to the guide', () => {
    renderAt('/my-requests')
    expect(screen.getByText('welcome')).toBeInTheDocument()
  })

  it('sends a user who has not consented yet to the guide', () => {
    state.appUser = { ...doneUser, consentAgreedAt: undefined }
    renderAt('/my-requests')
    expect(screen.getByText('welcome')).toBeInTheDocument()
  })

  it('sends an existing user missing only payment info to the guide once', () => {
    state.appUser = { ...doneUser, signature: '' }
    renderAt('/my-requests')
    expect(screen.getByText('welcome')).toBeInTheDocument()
  })

  it('leaves a user who already went through the guide alone', () => {
    state.appUser = { ...doneUser, signature: '', onboardingCompletedAt: '2026-01-01' }
    renderAt('/my-requests')
    expect(screen.getByText('page')).toBeInTheDocument()
  })

  it.each(['/profile', '/login'])('leaves %s alone', (path) => {
    renderAt(path)
    expect(screen.getByText('page')).toBeInTheDocument()
  })

  it('leaves a set-up user alone', () => {
    state.appUser = doneUser
    renderAt('/my-requests')
    expect(screen.getByText('page')).toBeInTheDocument()
  })

  it('says it is checking, not the app, before the user doc has loaded', () => {
    state.appUser = null
    renderAt('/my-requests')
    expect(screen.getByText('checking')).toBeInTheDocument()
    expect(screen.queryByText('page')).toBeNull()
  })

  it.each(['/login', '/profile'])('leaves %s alone before the user doc has loaded', (path) => {
    state.appUser = null
    renderAt(path)
    expect(screen.getByText('page')).toBeInTheDocument()
  })

  it('offers retry instead of checking forever when the user doc fails to load', () => {
    state.appUser = null
    state.userDocError = true
    renderAt('/profile')
    fireEvent.click(screen.getByRole('button', { name: /다시 시도|retry/i }))
    expect(state.retryUserDoc).toHaveBeenCalled()
    expect(screen.queryByText('page')).toBeNull()
  })

  it('leaves a signed-out visitor alone', () => {
    state.user = null
    state.appUser = null
    renderAt('/my-requests')
    expect(screen.getByText('page')).toBeInTheDocument()
  })
})
