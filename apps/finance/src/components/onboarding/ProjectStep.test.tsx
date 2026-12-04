import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ProjectStep from './ProjectStep'

const state = vi.hoisted(() => ({
  appUser: {} as Record<string, unknown>,
  navigate: vi.fn()
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ko' } })
}))
vi.mock('react-router-dom', () => ({ useNavigate: () => state.navigate }))
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ appUser: state.appUser })
}))
// The picker has its own tests: here it only needs to report a sent request.
vi.mock('../signup/ProjectRequestPicker', () => ({
  default: ({ onRequested }: { onRequested?: () => void }) => (
    <button type="button" onClick={onRequested}>
      fake-send
    </button>
  )
}))

beforeEach(() => {
  state.appUser = { uid: 'u1', requestedProjectId: null }
  state.navigate = vi.fn()
})

describe('ProjectStep', () => {
  it('shows the project picker', () => {
    render(<ProjectStep onNext={vi.fn()} />)
    expect(screen.getByText('fake-send')).toBeInTheDocument()
  })

  it('goes to the waiting screen once a request is sent', () => {
    render(<ProjectStep onNext={vi.fn()} />)
    fireEvent.click(screen.getByText('fake-send'))
    expect(state.navigate).toHaveBeenCalledWith('/awaiting-assignment', { replace: true })
  })

  it('goes to the waiting screen on 나중에 하기 without a request', () => {
    render(<ProjectStep onNext={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'common.next' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'onboarding.later' }))
    expect(state.navigate).toHaveBeenCalledWith('/awaiting-assignment', { replace: true })
  })

  it('goes back on 이전', () => {
    const onBack = vi.fn()
    render(<ProjectStep onNext={vi.fn()} onBack={onBack} />)
    fireEvent.click(screen.getByRole('button', { name: 'onboarding.previous' }))
    expect(onBack).toHaveBeenCalledTimes(1)
    expect(state.navigate).not.toHaveBeenCalled()
  })

  it('continues with 다음 when a request was already sent', () => {
    state.appUser = { uid: 'u1', requestedProjectId: 'p1' }
    render(<ProjectStep onNext={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'onboarding.later' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'common.next' }))
    expect(state.navigate).toHaveBeenCalledWith('/awaiting-assignment', { replace: true })
  })
})
