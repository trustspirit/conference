import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ko from '../locales/ko.json'
import { ACTION_PERMISSIONS } from '../lib/permissions'
import { GUIDE_ROLES, TABLE_ACTIONS } from '../lib/usageGuide'
import UsageGuidePage from './UsageGuidePage'

const { askAssistant, state } = vi.hoisted(() => ({
  askAssistant: vi.fn(),
  state: {
    system: 'member' as string,
    projectRole: 'finance_ops' as string | null,
    project: { id: 'p1', directorApprovalThreshold: 600000 } as Record<string, unknown> | null,
    loading: false,
    overrides: {} as Record<string, string>
  }
}))

function lookup(key: string): string {
  if (key in state.overrides) return state.overrides[key]
  const v = key
    .split('.')
    .reduce<unknown>((node, k) => (node as Record<string, unknown> | undefined)?.[k], ko)
  return typeof v === 'string' ? v : key
}

function koText(key: string, vars?: Record<string, unknown>): string {
  return lookup(key).replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(vars?.[name] ?? ''))
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: koText, i18n: { language: 'ko' } })
}))
vi.mock('../components/Layout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
}))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ appUser: { uid: 'u1', systemRole: state.system } })
}))
vi.mock('../contexts/ProjectContext', () => ({
  useProject: () => ({ currentProject: state.project, loading: state.loading })
}))
vi.mock('../hooks/useProjectRole', () => ({
  useProjectRole: () => state.projectRole
}))
vi.mock('trust-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('trust-ui-react')>()),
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
vi.mock('../contexts/ChatContext', () => ({
  useChatContext: () => ({ askAssistant })
}))

const roleName = (r: string) => (ko.role as Record<string, string>)[r]

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/guide']}>
      <UsageGuidePage />
    </MemoryRouter>
  )
}

function chip(role: string) {
  return within(screen.getByRole('group', { name: ko.usageGuide.roleLabel })).getByRole('button', {
    name: new RegExp(`^${roleName(role).replace(/[()]/g, '\\$&')}`)
  })
}

function stageButton(stage: 'create' | 'review' | 'approve' | 'settle') {
  return within(screen.getByRole('list', { name: ko.usageGuide.flowLabel })).getByRole('button', {
    name: ko.usageGuide.stages[stage].name
  })
}

describe('UsageGuidePage', () => {
  beforeEach(() => {
    askAssistant.mockClear()
    state.system = 'member'
    state.projectRole = 'finance_ops'
    state.project = { id: 'p1', directorApprovalThreshold: 600000 }
    state.loading = false
    state.overrides = {}
  })

  it('renders the 9 role chips with the viewer role pressed', () => {
    renderPage()
    const chips = within(screen.getByRole('group', { name: ko.usageGuide.roleLabel })).getAllByRole(
      'button'
    )
    expect(chips).toHaveLength(9)
    GUIDE_ROLES.forEach((r, i) => expect(chips[i]).toHaveTextContent(roleName(r)))
    expect(chip('finance_ops')).toHaveAttribute('aria-pressed', 'true')
    expect(chip('user')).toHaveAttribute('aria-pressed', 'false')
  })

  it('starts a super admin on the admin chip', () => {
    state.system = 'super_admin'
    state.projectRole = 'admin'
    renderPage()
    expect(chip('admin')).toHaveAttribute('aria-pressed', 'true')
  })

  it('marks the stages the selected role acts on', () => {
    state.projectRole = 'user'
    renderPage()
    fireEvent.click(chip('finance_ops'))
    expect(stageButton('create')).toHaveAttribute('data-active', 'true')
    expect(stageButton('review')).toHaveAttribute('data-active', 'true')
    expect(stageButton('approve')).toHaveAttribute('data-active', 'false')
    expect(stageButton('settle')).toHaveAttribute('data-active', 'false')
  })

  it('swaps the detail panel to the clicked stage with a 4-cell scope matrix', () => {
    renderPage()
    expect(
      screen.getByRole('heading', { level: 2, name: ko.usageGuide.stages.create.name })
    ).toBeInTheDocument()
    fireEvent.click(stageButton('review'))
    expect(stageButton('review')).toHaveAttribute('aria-pressed', 'true')
    expect(
      screen.getByRole('heading', { level: 2, name: ko.usageGuide.stages.review.name })
    ).toBeInTheDocument()
    const matrix = screen.getByRole('table', { name: ko.usageGuide.scopeLabel })
    const cells = within(matrix).getAllByRole('cell')
    expect(cells).toHaveLength(4)
    // finance_ops reviews only the operations committee
    expect(cells.map((c) => c.getAttribute('data-allowed'))).toEqual([
      'true',
      'true',
      'false',
      'false'
    ])
    expect(matrix).toHaveTextContent('600,000원')
  })

  it('uses the project threshold in the scope matrix', () => {
    state.project = { id: 'p1', directorApprovalThreshold: 1000000 }
    state.projectRole = 'approver_ops'
    renderPage()
    fireEvent.click(stageButton('approve'))
    expect(screen.getByRole('table', { name: ko.usageGuide.scopeLabel })).toHaveTextContent(
      '1,000,000원'
    )
  })

  it('links to the screen only for the viewer own role', () => {
    renderPage()
    fireEvent.click(stageButton('review'))
    expect(screen.getByRole('link', { name: ko.usageGuide.goToScreen })).toHaveAttribute(
      'href',
      '/admin/requests'
    )
    fireEvent.click(chip('finance_prep'))
    expect(screen.queryByRole('link', { name: ko.usageGuide.goToScreen })).not.toBeInTheDocument()
  })

  it('asks the assistant the stage question with the role name', () => {
    renderPage()
    fireEvent.click(stageButton('review'))
    fireEvent.click(screen.getByRole('button', { name: ko.usageGuide.askAi }))
    expect(askAssistant).toHaveBeenCalledWith(
      ko.usageGuide.stages.review.ask.replace('{{role}}', roleName('finance_ops'))
    )
  })

  it('follows renamed roles in notes and questions', () => {
    state.overrides = { 'role.executive': '총회장' }
    state.projectRole = 'executive'
    renderPage()
    fireEvent.click(stageButton('approve'))
    expect(screen.getAllByText(/총회장/, { selector: 'li' }).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: ko.usageGuide.askAi }))
    expect(askAssistant.mock.calls[0][0]).toContain('총회장')
  })

  it('names the committee in the vendor note from the committee label', () => {
    state.overrides = { 'committee.preparation': '물류 위원회' }
    renderPage()
    expect(screen.getByText(/물류 위원회로 고정/, { selector: 'li' })).toBeInTheDocument()
  })

  it('keeps the full table collapsed until asked, then highlights the selected column', () => {
    renderPage()
    expect(screen.queryByTestId('permission-table')).not.toBeInTheDocument()
    expect(screen.queryByTestId('permission-list')).not.toBeInTheDocument()
    const toggle = screen.getByRole('button', { name: ko.usageGuide.tableShow })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle).toHaveAccessibleName(ko.usageGuide.tableHide)
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toContainElement(
      screen.getByTestId('permission-table')
    )
    const table = screen.getByTestId('permission-table')
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(TABLE_ACTIONS.length)
    expect(rows).toHaveLength(11)
    const col = GUIDE_ROLES.indexOf('finance_ops')
    rows.forEach((row, i) => {
      const cells = within(row).getAllByRole('cell')
      expect(cells[col]).toHaveAttribute('data-selected', 'true')
      expect(cells[col]).toHaveAttribute(
        'data-allowed',
        String(ACTION_PERMISSIONS[TABLE_ACTIONS[i]].includes('finance_ops'))
      )
    })
  })

  it('lists the allowed roles per action for small screens', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: ko.usageGuide.tableShow }))
    const list = screen.getByTestId('permission-list')
    const entries = list.querySelectorAll(':scope > li')
    expect(entries).toHaveLength(TABLE_ACTIONS.length)
    entries.forEach((entry, i) => {
      const action = TABLE_ACTIONS[i]
      const tags = within(entry as HTMLElement).queryAllByRole('listitem')
      expect(tags.map((tag) => tag.textContent)).toEqual(
        GUIDE_ROLES.filter((r) => ACTION_PERMISSIONS[action].includes(r)).map(roleName)
      )
      tags.forEach((tag) =>
        expect(tag).toHaveAttribute(
          'data-selected',
          String(tag.textContent === roleName('finance_ops'))
        )
      )
    })
  })

  it('wraps the role chips instead of scrolling sideways', () => {
    renderPage()
    const group = screen.getByRole('group', { name: ko.usageGuide.roleLabel })
    expect(group.className).not.toMatch(/overflow-x/)
    expect(group).toHaveClass('flex-wrap')
  })

  it('picks the role from a select on small screens, driving the same state', () => {
    state.projectRole = 'user'
    renderPage()
    const select = within(screen.getByTestId('role-select')).getByRole('combobox', {
      name: ko.usageGuide.roleLabel
    })
    expect(select).toHaveValue('user')
    expect(within(select).getAllByRole('option')).toHaveLength(9)
    fireEvent.change(select, { target: { value: 'finance_ops' } })
    expect(stageButton('review')).toHaveAttribute('data-active', 'true')
    expect(stageButton('approve')).toHaveAttribute('data-active', 'false')
    expect(chip('finance_ops')).toHaveAttribute('aria-pressed', 'true')
  })

  it('links the settings tool only for a system admin account', () => {
    state.projectRole = 'admin'
    state.system = 'member'
    const { unmount } = renderPage()
    const openSettings = () =>
      fireEvent.click(
        within(screen.getByRole('list', { name: ko.usageGuide.toolsTitle })).getByRole('button', {
          name: ko.usageGuide.tools.settings.name
        })
      )
    openSettings()
    expect(screen.getByText(/시스템 관리자 계정만/, { selector: 'p' })).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: ko.usageGuide.goToScreen, hidden: false })
    ).toHaveAttribute('href', '/request/new')
    unmount()
    state.system = 'admin'
    renderPage()
    openSettings()
    expect(
      screen
        .getAllByRole('link', { name: ko.usageGuide.goToScreen })
        .map((a) => a.getAttribute('href'))
    ).toContain('/settings')
  })

  it('names the ops budget from the dashboard tab label', () => {
    state.overrides = { 'committee.operations': '세션 위원회' }
    renderPage()
    const tools = within(screen.getByRole('list', { name: ko.usageGuide.toolsTitle }))
    fireEvent.click(tools.getByRole('button', { name: ko.dashboard.tabs.opsBudget }))
    expect(screen.getByText(/세션 위원회가 정한/)).toBeInTheDocument()
  })

  it('expands one tool at a time', () => {
    renderPage()
    const tools = within(screen.getByRole('list', { name: ko.usageGuide.toolsTitle }))
    const dashboard = tools.queryByRole('button', { name: ko.usageGuide.tools.dashboard.name })
    // finance_ops cannot open the dashboard overview, only the ops budget
    expect(dashboard).not.toBeInTheDocument()
    const ops = tools.getByRole('button', { name: ko.dashboard.tabs.opsBudget })
    const profile = tools.getByRole('button', { name: ko.usageGuide.tools.profile.name })
    fireEvent.click(ops)
    expect(ops).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(profile)
    expect(ops).toHaveAttribute('aria-expanded', 'false')
    expect(profile).toHaveAttribute('aria-expanded', 'true')
  })

  it('starts a viewer with no current project on the user chip with no links', () => {
    state.project = null
    state.projectRole = null
    renderPage()
    expect(chip('user')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('link', { name: ko.usageGuide.goToScreen })).not.toBeInTheDocument()
    fireEvent.click(
      within(screen.getByRole('list', { name: ko.usageGuide.toolsTitle })).getByRole('button', {
        name: ko.usageGuide.tools.profile.name
      })
    )
    expect(screen.queryByRole('link', { name: ko.usageGuide.goToScreen })).not.toBeInTheDocument()
  })
})
