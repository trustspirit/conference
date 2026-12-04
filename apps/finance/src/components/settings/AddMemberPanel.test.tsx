import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import AddMemberPanel from './AddMemberPanel'
import type { AppUser, Project } from '../../types'

const state = vi.hoisted(() => ({
  users: [] as Array<Record<string, unknown>>,
  joinRequests: [] as Array<Record<string, unknown>>,
  systemRole: 'member' as string,
  mutate: vi.fn(),
  decline: vi.fn(),
  toast: vi.fn()
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.count !== undefined ? `${k}:${o.count}` : k),
    i18n: { language: 'ko' }
  })
}))
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ appUser: { uid: 'me', systemRole: state.systemRole } })
}))
vi.mock('../../hooks/queries/useUsers', () => ({
  useUsers: () => ({ data: state.users, isLoading: false })
}))
vi.mock('../../hooks/queries/useSignupRequest', () => ({
  useJoinRequests: () => ({ data: state.joinRequests, isLoading: false }),
  useDeclineJoinRequest: () => ({ mutateAsync: state.decline })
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
    disabled,
    'aria-label': ariaLabel
  }: {
    options: Array<{ value: string; label: string }>
    value: string
    onChange: (v: string) => void
    disabled?: boolean
    'aria-label'?: string
  }) => (
    <select
      aria-label={ariaLabel}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}))

const project = { id: 'p1', name: 'P1', memberRoles: { me: 'admin' } } as unknown as Project

const pending = (uid: string, email: string, requestedProjectId: string | null = null) =>
  ({
    uid,
    email,
    displayName: `${uid} name`,
    systemRole: 'member',
    assignedProjectCount: 0,
    requestedProjectId
  }) as Partial<AppUser>
const active = (uid: string, email: string) =>
  ({
    uid,
    email,
    displayName: `${uid} name`,
    systemRole: 'member',
    assignedProjectCount: 1
  }) as Partial<AppUser>

beforeEach(() => {
  const asker = pending('asker', 'asker@x.com', 'p1')
  state.users = [
    active('act', 'act@x.com'),
    pending('other', 'other@x.com', 'p2'),
    pending('none', 'none@x.com'),
    asker
  ]
  state.joinRequests = [asker]
  state.systemRole = 'member'
  state.mutate = vi.fn()
  state.decline = vi.fn().mockResolvedValue(undefined)
  state.toast = vi.fn()
})

const requestList = () => screen.getByTestId('join-requests')
const addList = () => screen.getByTestId('add-candidates')

describe('AddMemberPanel', () => {
  it('lists join requests for this project in their own section', () => {
    render(<AddMemberPanel project={project} />)
    const section = requestList()
    expect(within(section).getByText('members.joinRequestsTitle')).toBeInTheDocument()
    expect(within(section).getByText('asker@x.com')).toBeInTheDocument()
    expect(within(section).queryByText('other@x.com')).not.toBeInTheDocument()
    expect(within(section).queryByText('none@x.com')).not.toBeInTheDocument()
  })

  it('puts the request section before the general add list', () => {
    render(<AddMemberPanel project={project} />)
    expect(
      requestList().compareDocumentPosition(addList()) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })

  it('renders no request section when nobody asked for this project', () => {
    state.joinRequests = []
    render(<AddMemberPanel project={project} />)
    expect(screen.queryByTestId('join-requests')).not.toBeInTheDocument()
    expect(screen.queryByText('members.joinRequestsTitle')).not.toBeInTheDocument()
  })

  it('drops requesters who are already members (assignment trigger lag)', () => {
    render(<AddMemberPanel project={{ ...project, memberRoles: { me: 'admin', asker: 'user' } }} />)
    expect(screen.queryByTestId('join-requests')).not.toBeInTheDocument()
  })

  it('excludes every pending account from the general list for a project admin', () => {
    render(<AddMemberPanel project={project} />)
    const list = addList()
    expect(within(list).getByText('act@x.com')).toBeInTheDocument()
    expect(within(list).queryByText('other@x.com')).not.toBeInTheDocument()
    expect(within(list).queryByText('none@x.com')).not.toBeInTheDocument()
    expect(within(list).queryByText('asker@x.com')).not.toBeInTheDocument()
  })

  it('lets super_admin add pending accounts from the general list, after requests', () => {
    state.systemRole = 'super_admin'
    render(<AddMemberPanel project={project} />)
    const list = addList()
    expect(within(list).getByText('act@x.com')).toBeInTheDocument()
    expect(within(list).getByText('other@x.com')).toBeInTheDocument()
    expect(within(list).getByText('none@x.com')).toBeInTheDocument()
    // The requester shows once, in the request section.
    expect(within(list).queryByText('asker@x.com')).not.toBeInTheDocument()
    expect(within(requestList()).getByText('asker@x.com')).toBeInTheDocument()
  })

  it('approves a request with the default role user', () => {
    render(<AddMemberPanel project={project} />)
    fireEvent.click(
      within(requestList()).getByRole('button', { name: 'members.joinRequestApprove' })
    )
    expect(state.mutate).toHaveBeenCalledWith(
      { projectId: 'p1', uid: 'asker', role: 'user' },
      expect.anything()
    )
  })

  it('approves a request with the chosen role', () => {
    render(<AddMemberPanel project={project} />)
    const section = requestList()
    fireEvent.change(within(section).getByLabelText('role.label'), {
      target: { value: 'finance_ops' }
    })
    fireEvent.click(within(section).getByRole('button', { name: 'members.joinRequestApprove' }))
    expect(state.mutate).toHaveBeenCalledWith(
      { projectId: 'p1', uid: 'asker', role: 'finance_ops' },
      expect.anything()
    )
  })
  it('declines a request only after confirming', async () => {
    render(<AddMemberPanel project={project} />)
    fireEvent.click(
      within(requestList()).getByRole('button', { name: 'members.joinRequestDecline' })
    )
    expect(state.decline).not.toHaveBeenCalled()
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'members.joinRequestDecline' })
    )
    await waitFor(() =>
      expect(state.decline).toHaveBeenCalledWith({ uid: 'asker', projectId: 'p1' })
    )
  })

  it('locks a system admin to the admin role with a hint, and stores a plain membership', () => {
    state.users = [
      { ...active('sys', 'sys@x.com'), systemRole: 'admin' },
      active('act', 'act@x.com')
    ]
    state.joinRequests = []
    render(<AddMemberPanel project={project} />)
    const rows = within(addList()).getAllByRole('listitem')
    const sysRow = rows.find((r) => within(r).queryByText('sys@x.com'))!
    const select = within(sysRow).getByLabelText('role.label') as HTMLSelectElement
    expect(select.value).toBe('admin')
    expect(select).toBeDisabled()
    expect(within(sysRow).getByText('members.systemAdminAutoAdminHint')).toBeInTheDocument()
    const actRow = rows.find((r) => within(r).queryByText('act@x.com'))!
    expect(within(actRow).getByLabelText('role.label')).not.toBeDisabled()
    expect(within(actRow).queryByText('members.systemAdminAutoAdminHint')).not.toBeInTheDocument()

    fireEvent.click(within(sysRow).getByText('members.add'))
    expect(state.mutate).toHaveBeenCalledWith(
      { projectId: 'p1', uid: 'sys', role: 'user' },
      expect.anything()
    )
  })
})
