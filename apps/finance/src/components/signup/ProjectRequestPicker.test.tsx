import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import ProjectRequestPicker from './ProjectRequestPicker'

const state = vi.hoisted(() => ({
  projects: [] as Array<Record<string, unknown>> | undefined,
  isLoading: false,
  isError: false,
  defaultProjectId: 'def' as string | null,
  requestedProjectId: null as string | null,
  mutate: vi.fn(),
  isPending: false,
  toast: vi.fn()
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.name ? `${k}:${String(o.name)}` : k),
    i18n: { language: 'ko' }
  })
}))
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    appUser: { uid: 'u1', requestedProjectId: state.requestedProjectId }
  })
}))
vi.mock('../../hooks/queries/useSignupRequest', () => ({
  usePublicProjects: () => ({
    data: state.projects,
    isLoading: state.isLoading,
    isError: state.isError
  }),
  useRequestProject: () => ({ mutate: state.mutate, isPending: state.isPending })
}))
vi.mock('../../hooks/queries/useSettings', () => ({
  useGlobalSettings: () => ({
    data: state.defaultProjectId ? { defaultProjectId: state.defaultProjectId } : null,
    isLoading: false
  })
}))
vi.mock('trust-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('trust-ui-react')>()),
  useToast: () => ({ toast: state.toast })
}))

const p = (id: string, name: string) => ({ id, name, isActive: true, visibility: 'public' })

beforeEach(() => {
  state.projects = [p('b', '나중 프로젝트'), p('def', '기본 프로젝트'), p('a', '가나 프로젝트')]
  state.isLoading = false
  state.isError = false
  state.defaultProjectId = 'def'
  state.requestedProjectId = null
  state.mutate = vi.fn()
  state.isPending = false
  state.toast = vi.fn()
})

describe('ProjectRequestPicker', () => {
  it('lists requestable projects with the default first and a default badge', () => {
    render(<ProjectRequestPicker />)
    expect(screen.getByText('awaiting.pickTitle')).toBeInTheDocument()
    const radios = screen.getAllByRole('radio')
    expect(radios.map((r) => (r as HTMLInputElement).value)).toEqual(['def', 'a', 'b'])
    const badges = screen.getAllByText('awaiting.defaultBadge')
    expect(badges).toHaveLength(1)
    const defaultRow = screen.getByTestId('signup-project-def')
    expect(within(defaultRow).getByText('awaiting.defaultBadge')).toBeInTheDocument()
  })

  it('keeps the rows in one column so the group gap cannot unevenly space them', () => {
    render(<ProjectRequestPicker />)
    const group = screen.getByRole('radiogroup')
    expect(group.children).toHaveLength(1)
    expect(group.firstElementChild).toBe(screen.getByTestId('signup-project-rows'))
    expect(within(screen.getByTestId('signup-project-rows')).getAllByRole('radio')).toHaveLength(3)
  })

  it('sends the selected project id', () => {
    render(<ProjectRequestPicker />)
    fireEvent.click(screen.getByLabelText('가나 프로젝트'))
    fireEvent.click(screen.getByRole('button', { name: 'awaiting.send' }))
    expect(state.mutate).toHaveBeenCalledTimes(1)
    expect(state.mutate.mock.calls[0][0]).toEqual({ uid: 'u1', projectId: 'a' })
  })

  it('toasts on success and a danger toast on failure', () => {
    render(<ProjectRequestPicker />)
    fireEvent.click(screen.getByLabelText('가나 프로젝트'))
    fireEvent.click(screen.getByRole('button', { name: 'awaiting.send' }))
    const opts = state.mutate.mock.calls[0][1]
    opts.onSuccess()
    expect(state.toast).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: 'awaiting.requested:가나 프로젝트' })
    )
    opts.onError(new Error('x'))
    expect(state.toast).toHaveBeenLastCalledWith(
      expect.objectContaining({ variant: 'danger', message: 'awaiting.requestFailed' })
    )
  })

  it('tells the caller once a request is sent, not when it fails', () => {
    const onRequested = vi.fn()
    render(<ProjectRequestPicker onRequested={onRequested} />)
    fireEvent.click(screen.getByLabelText('가나 프로젝트'))
    fireEvent.click(screen.getByRole('button', { name: 'awaiting.send' }))
    const opts = state.mutate.mock.calls[0][1]
    opts.onError(new Error('x'))
    expect(onRequested).not.toHaveBeenCalled()
    opts.onSuccess()
    expect(onRequested).toHaveBeenCalledTimes(1)
  })

  it('shows the sent request with a change button that reopens the list', () => {
    state.requestedProjectId = 'a'
    render(<ProjectRequestPicker />)
    expect(screen.getByText('awaiting.requestSent:가나 프로젝트')).toBeInTheDocument()
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'awaiting.change' }))
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(screen.getByLabelText('가나 프로젝트')).toBeChecked()
  })

  it('asks to pick again when the requested project is no longer listed', () => {
    state.requestedProjectId = 'gone'
    render(<ProjectRequestPicker />)
    expect(screen.getByText('awaiting.requestUnavailable')).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(screen.queryByText(/awaiting\.requestSent/)).not.toBeInTheDocument()
  })

  it('says so when no project is open for signups', () => {
    state.projects = []
    render(<ProjectRequestPicker />)
    expect(screen.getByText('awaiting.noPublicProjects')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'awaiting.send' })).not.toBeInTheDocument()
  })

  it('shows skeleton rows while loading', () => {
    state.isLoading = true
    state.projects = undefined
    render(<ProjectRequestPicker />)
    expect(screen.getByTestId('signup-projects-loading')).toBeInTheDocument()
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
  })
})
