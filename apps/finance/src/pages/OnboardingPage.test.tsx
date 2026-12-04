import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ko from '../locales/ko.json'
import OnboardingPage from './OnboardingPage'

const state = vi.hoisted(() => ({
  user: { uid: 'u1' } as Record<string, unknown> | null,
  appUser: null as Record<string, unknown> | null,
  loading: false,
  logout: vi.fn()
}))

function koText(key: string, opts?: Record<string, unknown>): string {
  const v = key
    .split('.')
    .reduce<unknown>((node, k) => (node as Record<string, unknown> | undefined)?.[k], ko)
  if (typeof v !== 'string') return key
  return v.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(opts?.[name] ?? ''))
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: koText, i18n: { language: 'ko' } })
}))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: state.user,
    appUser: state.appUser,
    loading: state.loading,
    logout: state.logout
  })
}))
vi.mock('../components/onboarding/BasicsStep', () => ({
  default: ({ onNext }: { onNext: () => void }) => (
    <button type="button" onClick={onNext}>
      basics-step
    </button>
  )
}))

const pendingUser = {
  uid: 'u1',
  name: 'A',
  displayName: '',
  systemRole: 'member',
  assignedProjectCount: 0
}

const doneUser = {
  ...pendingUser,
  displayName: 'Ann',
  consentAgreedAt: '2026-01-01',
  assignedProjectCount: 1,
  onboardingCompletedAt: '2026-01-01'
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/welcome']}>
      <Routes>
        <Route path="/welcome" element={<OnboardingPage />} />
        <Route path="/" element={<div>home</div>} />
        <Route path="/login" element={<div>login</div>} />
      </Routes>
    </MemoryRouter>
  )
}

beforeEach(() => {
  state.user = { uid: 'u1' }
  state.appUser = pendingUser
  state.loading = false
  state.logout = vi.fn()
})

describe('OnboardingPage', () => {
  it('opens a pending user on the basics step of five', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: '기본 정보' })).toBeInTheDocument()
    expect(screen.getByText('1 / 5')).toBeInTheDocument()
    expect(screen.getByText('basics-step')).toBeInTheDocument()
  })

  it('counts four steps for an assigned user', () => {
    state.appUser = { ...pendingUser, assignedProjectCount: 2 }
    renderPage()
    expect(screen.getByText('1 / 4')).toBeInTheDocument()
  })

  it('sends a user with nothing left to set up home', () => {
    state.appUser = doneUser
    renderPage()
    expect(screen.getByText('home')).toBeInTheDocument()
  })

  it('sends a signed-out visitor to login', () => {
    state.user = null
    state.appUser = null
    renderPage()
    expect(screen.getByText('login')).toBeInTheDocument()
  })

  it('waits for the user doc instead of redirecting while it loads', () => {
    state.appUser = null
    const { rerender } = renderPage()
    expect(screen.queryByText('home')).not.toBeInTheDocument()
    state.appUser = pendingUser
    rerender(
      <MemoryRouter initialEntries={['/welcome']}>
        <Routes>
          <Route path="/welcome" element={<OnboardingPage />} />
          <Route path="/" element={<div>home</div>} />
        </Routes>
      </MemoryRouter>
    )
    expect(screen.getByText('1 / 5')).toBeInTheDocument()
  })

  it('finishes the guide when the next step is not available yet', () => {
    renderPage()
    fireEvent.click(screen.getByText('basics-step'))
    expect(screen.getByText('home')).toBeInTheDocument()
  })

  it('has a logout link in the header', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }))
    expect(state.logout).toHaveBeenCalledTimes(1)
  })
})
