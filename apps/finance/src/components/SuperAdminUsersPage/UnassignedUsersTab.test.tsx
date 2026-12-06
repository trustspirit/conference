import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import UnassignedUsersTab from './UnassignedUsersTab'

const state = vi.hoisted(() => ({
  users: [] as Array<Record<string, unknown>>,
  mutate: vi.fn(),
  toast: vi.fn(),
  defaultProjectId: 'def' as string,
  defClosed: false
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.name ? `${k}:${String(o.name)}` : k),
    i18n: { language: 'ko' }
  })
}))
vi.mock('../../hooks/queries/useUsers', () => ({
  useUsers: () => ({ data: state.users, isLoading: false })
}))
vi.mock('../../contexts/ProjectContext', () => ({
  useProject: () => ({
    projects: [
      { id: 'old', name: '지난 대회', isActive: true, closedAt: 1, memberRoles: {} },
      { id: 'cur', name: '현재 대회', isActive: true, memberRoles: {} },
      { id: 'p2', name: '두번째', isActive: true, memberRoles: {} },
      {
        id: 'def',
        name: '기본 대회',
        isActive: true,
        closedAt: state.defClosed ? 1 : null,
        memberRoles: {}
      }
    ],
    currentProject: { id: 'p2', name: '두번째', memberRoles: {} }
  })
}))
vi.mock('../../hooks/queries/useSettings', () => ({
  useGlobalSettings: () => ({ data: { defaultProjectId: state.defaultProjectId } })
}))
vi.mock('../../hooks/queries/useProjects', () => ({
  useAddProjectMember: () => ({ mutate: state.mutate, isPending: false, variables: undefined })
}))
vi.mock('trust-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('trust-ui-react')>()),
  useToast: () => ({ toast: state.toast }),
  Select: ({
    options,
    value,
    onChange,
    'aria-label': ariaLabel
  }: {
    options: Array<{ value: string; label: string }>
    value: string
    onChange: (v: string) => void
    'aria-label'?: string
  }) => (
    <select aria-label={ariaLabel} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}))

const pending = (uid: string, email: string, requestedProjectId?: string | null) => ({
  uid,
  email,
  systemRole: 'member',
  assignedProjectCount: 0,
  requestedProjectId
})

beforeEach(() => {
  state.users = [pending('a', 'a@x.com', 'p2'), pending('b', 'b@x.com')]
  state.mutate = vi.fn()
  state.toast = vi.fn()
  state.defaultProjectId = 'def'
  state.defClosed = false
})

const row = (uid: string) => screen.getByTestId(`unassigned-${uid}`)

describe('UnassignedUsersTab', () => {
  it('shows the requested project name and preselects it', () => {
    render(<UnassignedUsersTab />)
    const r = row('a')
    expect(within(r).getByText('superAdmin.requestedProject:두번째')).toBeInTheDocument()
    expect((within(r).getByLabelText('project.select') as HTMLSelectElement).value).toBe('p2')
  })

  const selectedFor = (uid: string) =>
    (within(row(uid)).getByLabelText('project.select') as HTMLSelectElement).value

  it('says no request and falls back to the default conference, not the header one', () => {
    render(<UnassignedUsersTab />)
    expect(within(row('b')).getByText('superAdmin.requestedNone')).toBeInTheDocument()
    expect(selectedFor('b')).toBe('def')
  })

  it('falls back to the first active conference when the default is closed', () => {
    state.defClosed = true
    render(<UnassignedUsersTab />)
    expect(selectedFor('b')).toBe('cur')
  })

  it('neither offers nor preselects a closed conference, even when requested', () => {
    state.users = [pending('c', 'c@x.com', 'old')]
    render(<UnassignedUsersTab />)
    expect(selectedFor('c')).toBe('def')
    expect(within(row('c')).queryByRole('option', { name: '지난 대회' })).not.toBeInTheDocument()
  })

  it('assigns to the requested project by default', () => {
    render(<UnassignedUsersTab />)
    fireEvent.click(within(row('a')).getByRole('button', { name: 'superAdmin.assign' }))
    expect(state.mutate).toHaveBeenCalledWith(
      { projectId: 'p2', uid: 'a', role: 'user' },
      expect.anything()
    )
  })
})
