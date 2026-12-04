import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ko from '../locales/ko.json'
import OnboardingPage from './OnboardingPage'

const state = vi.hoisted(() => ({
  user: { uid: 'u1' } as Record<string, unknown> | null,
  appUser: null as Record<string, unknown> | null,
  loading: false,
  logout: vi.fn(),
  updateDoc: vi.fn()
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
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  updateDoc: (...args: unknown[]) => state.updateDoc(...args),
  serverTimestamp: () => 'SERVER_TS'
}))
vi.mock('@conference/firebase', () => ({ db: {} }))

// Each step is a row of buttons named after it, wired to the props it receives.
function fakeStep(name: string) {
  return {
    default: ({
      onNext,
      onBack,
      onSkip
    }: {
      onNext: () => void
      onBack?: () => void
      onSkip?: () => void
    }) => (
      <div>
        <button type="button" onClick={onNext}>
          {name}-next
        </button>
        {onBack && (
          <button type="button" onClick={onBack}>
            {name}-back
          </button>
        )}
        {onSkip && (
          <button type="button" onClick={onSkip}>
            {name}-skip
          </button>
        )}
      </div>
    )
  }
}
vi.mock('../components/onboarding/BasicsStep', () => fakeStep('basics'))
vi.mock('../components/onboarding/BankStep', () => fakeStep('bank'))
vi.mock('../components/onboarding/BankBookStep', () => fakeStep('bankbook'))
vi.mock('../components/onboarding/SignatureStep', () => fakeStep('signature'))
vi.mock('../components/onboarding/ProjectStep', () => fakeStep('project'))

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

function renderPage(entry = '/welcome') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/welcome" element={<OnboardingPage />} />
        <Route path="/" element={<div>home</div>} />
        <Route path="/login" element={<div>login</div>} />
        <Route path="/awaiting-assignment" element={<div>awaiting</div>} />
      </Routes>
    </MemoryRouter>
  )
}

beforeEach(() => {
  state.user = { uid: 'u1' }
  state.appUser = pendingUser
  state.loading = false
  state.logout = vi.fn()
  state.updateDoc = vi.fn().mockResolvedValue(undefined)
})

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const markerWrites = () =>
  state.updateDoc.mock.calls.filter(([, data]) => 'onboardingCompletedAt' in (data as object))

const paymentInfo = {
  bankName: 'B',
  bankAccount: '1',
  bankBookPath: 'p',
  signature: 's'
}

describe('OnboardingPage', () => {
  it('opens a pending user on the basics step of five', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: '기본 정보' })).toBeInTheDocument()
    expect(screen.getByText('1 / 5')).toBeInTheDocument()
    expect(screen.getByText('basics-next')).toBeInTheDocument()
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

  it('writes the marker exactly once on reaching the optional steps', () => {
    renderPage()
    click('basics-next')
    expect(screen.getByText('2 / 5')).toBeInTheDocument()
    expect(markerWrites()).toEqual([['users/u1', { onboardingCompletedAt: 'SERVER_TS' }]])
    click('bank-next')
    click('bankbook-back')
    click('bank-back')
    click('basics-next')
    click('bank-skip')
    expect(screen.getByText('3 / 5')).toBeInTheDocument()
    expect(markerWrites()).toHaveLength(1)
  })

  it('does not write the marker while still on the basics step', () => {
    renderPage()
    expect(state.updateDoc).not.toHaveBeenCalled()
  })

  it('sends an assigned user who finishes the signature step home', () => {
    state.appUser = { ...pendingUser, assignedProjectCount: 1 }
    renderPage()
    click('basics-next')
    click('bank-next')
    click('bankbook-skip')
    click('signature-next')
    expect(screen.getByText('home')).toBeInTheDocument()
  })

  it('takes a pending user from the signature step to the project step', () => {
    renderPage()
    click('basics-next')
    click('bank-skip')
    click('bankbook-skip')
    click('signature-skip')
    expect(screen.getByRole('heading', { level: 1, name: '가입할 대회' })).toBeInTheDocument()
    expect(screen.getByText('5 / 5')).toBeInTheDocument()
    click('project-back')
    expect(screen.getByText('4 / 5')).toBeInTheDocument()
  })

  it('takes a pending user with nothing optional missing from basics to the project step', () => {
    state.appUser = { ...pendingUser, ...paymentInfo }
    renderPage()
    click('basics-next')
    expect(screen.getByText('5 / 5')).toBeInTheDocument()
    expect(markerWrites()).toHaveLength(1)
  })

  it('keeps the step count and destination when an admin assigns the user mid-guide', () => {
    const { rerender } = renderPage()
    click('basics-next')
    state.appUser = { ...pendingUser, assignedProjectCount: 1 }
    rerender(
      <MemoryRouter initialEntries={['/welcome']}>
        <Routes>
          <Route path="/welcome" element={<OnboardingPage />} />
          <Route path="/awaiting-assignment" element={<div>awaiting</div>} />
          <Route path="/" element={<div>home</div>} />
        </Routes>
      </MemoryRouter>
    )
    expect(screen.getByText('2 / 5')).toBeInTheDocument()
    click('bank-skip')
    click('bankbook-skip')
    click('signature-skip')
    expect(screen.getByText('5 / 5')).toBeInTheDocument()
  })

  it('sends a user assigned mid-guide home when the guide was not pending', () => {
    state.appUser = { ...pendingUser, assignedProjectCount: 1 }
    const { rerender } = renderPage()
    click('basics-next')
    state.appUser = { ...pendingUser, assignedProjectCount: 0 }
    rerender(
      <MemoryRouter initialEntries={['/welcome']}>
        <Routes>
          <Route path="/welcome" element={<OnboardingPage />} />
          <Route path="/awaiting-assignment" element={<div>awaiting</div>} />
          <Route path="/" element={<div>home</div>} />
        </Routes>
      </MemoryRouter>
    )
    expect(screen.getByText('2 / 4')).toBeInTheDocument()
    click('bank-skip')
    click('bankbook-skip')
    click('signature-skip')
    expect(screen.getByText('home')).toBeInTheDocument()
  })

  it('opens an existing user at the first missing step and marks the guide shown', () => {
    state.appUser = { ...doneUser, ...paymentInfo, signature: '', onboardingCompletedAt: null }
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: '서명' })).toBeInTheDocument()
    expect(screen.getByText('4 / 4')).toBeInTheDocument()
    // Nothing before the first shown step to go back to.
    expect(screen.queryByRole('button', { name: 'signature-back' })).not.toBeInTheDocument()
    expect(markerWrites()).toHaveLength(1)
  })

  it('marks the guide and finishes when basics completes with nothing optional missing', () => {
    state.appUser = {
      ...doneUser,
      ...paymentInfo,
      consentAgreedAt: undefined,
      onboardingCompletedAt: null
    }
    renderPage()
    click('basics-next')
    expect(markerWrites()).toHaveLength(1)
    expect(screen.getByText('home')).toBeInTheDocument()
  })

  it('does not rewrite a marker the user already has', () => {
    state.appUser = { ...pendingUser, onboardingCompletedAt: '2026-01-01' }
    renderPage()
    click('basics-next')
    expect(screen.getByText('2 / 5')).toBeInTheDocument()
    expect(markerWrites()).toHaveLength(0)
  })

  it('reads the step from the URL so back and forward move through the guide', () => {
    state.appUser = { ...pendingUser, displayName: 'Ann', consentAgreedAt: '2026-01-01' }
    renderPage('/welcome?step=bankbook')
    expect(screen.getByText('3 / 5')).toBeInTheDocument()
    click('bankbook-back')
    expect(screen.getByText('2 / 5')).toBeInTheDocument()
  })

  it('keeps a user without basics on the basics step whatever the URL says', () => {
    renderPage('/welcome?step=bankbook')
    expect(screen.getByText('1 / 5')).toBeInTheDocument()
  })

  it('has a logout link in the header', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }))
    expect(state.logout).toHaveBeenCalledTimes(1)
  })
})
