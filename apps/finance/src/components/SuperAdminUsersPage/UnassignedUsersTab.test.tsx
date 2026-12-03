import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import UnassignedUsersTab from './UnassignedUsersTab'

const state = vi.hoisted(() => ({
  users: [] as Array<Record<string, unknown>>,
  mutate: vi.fn(),
  toast: vi.fn()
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
      { id: 'cur', name: '현재 프로젝트', memberRoles: {} },
      { id: 'p2', name: '두번째', memberRoles: {} }
    ],
    currentProject: { id: 'cur', name: '현재 프로젝트', memberRoles: {} }
  })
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
})

const row = (uid: string) => screen.getByTestId(`unassigned-${uid}`)

describe('UnassignedUsersTab', () => {
  it('shows the requested project name and preselects it', () => {
    render(<UnassignedUsersTab />)
    const r = row('a')
    expect(within(r).getByText('superAdmin.requestedProject:두번째')).toBeInTheDocument()
    expect((within(r).getByLabelText('project.select') as HTMLSelectElement).value).toBe('p2')
  })

  it('says no request and falls back to the current project', () => {
    render(<UnassignedUsersTab />)
    const r = row('b')
    expect(within(r).getByText('superAdmin.requestedNone')).toBeInTheDocument()
    expect((within(r).getByLabelText('project.select') as HTMLSelectElement).value).toBe('cur')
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
