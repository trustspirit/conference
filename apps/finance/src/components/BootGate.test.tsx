import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import BootGate from './BootGate'

const state = vi.hoisted(() => ({
  user: null as { uid: string } | null,
  appUser: null as { uid: string } | null,
  loading: true,
  projectsLoading: false,
  userDocError: false,
  retryUserDoc: vi.fn()
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ko' } })
}))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => state
}))
vi.mock('../contexts/ProjectContext', () => ({
  useProject: () => ({ loading: state.projectsLoading })
}))

beforeEach(() => {
  Object.assign(state, {
    user: null,
    appUser: null,
    loading: true,
    projectsLoading: false,
    userDocError: false
  })
})

describe('BootGate', () => {
  it('keeps one session check up from session restore through projects, then shows the page', () => {
    const ui = () => (
      <BootGate>
        <div>page</div>
      </BootGate>
    )
    const { rerender } = render(ui())
    const check = screen.getByRole('status')

    const steps: Partial<typeof state>[] = [
      { user: { uid: 'u1' } },
      { appUser: { uid: 'u1' }, loading: false, projectsLoading: true }
    ]
    for (const step of steps) {
      Object.assign(state, step)
      rerender(ui())
      expect(screen.getByRole('status')).toBe(check)
      expect(screen.queryByText('page')).toBeNull()
    }

    state.projectsLoading = false
    rerender(ui())
    expect(screen.getByText('page')).toBeInTheDocument()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('offers retry instead of checking forever when the user doc fails to load', () => {
    Object.assign(state, { user: { uid: 'u1' }, loading: false, userDocError: true })
    render(
      <BootGate>
        <div>page</div>
      </BootGate>
    )
    fireEvent.click(screen.getByRole('button', { name: /다시 시도|retry/i }))
    expect(state.retryUserDoc).toHaveBeenCalled()
    expect(screen.queryByText('page')).toBeNull()
  })
})
