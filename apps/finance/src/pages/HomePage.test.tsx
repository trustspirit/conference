import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from 'trust-ui-react'
import ko from '../locales/ko.json'
import type { PaymentRequest } from '../types'
import HomePage from './HomePage'

const state = vi.hoisted(() => ({
  appUser: {} as Record<string, unknown>,
  project: null as Record<string, unknown> | null,
  projectsLoading: false,
  mine: [] as unknown[],
  page: [] as unknown[],
  cancel: vi.fn(),
  open: [] as unknown[],
  approved: [] as unknown[],
  joins: [] as unknown[],
  budget: null as null | { percent: number; warning: boolean; exceeded: boolean },
  calls: { open: [] as unknown[], approved: [] as unknown[], joins: [] as unknown[] }
}))

function koText(key: string, vars?: Record<string, unknown>): string {
  const v = key
    .split('.')
    .reduce<unknown>((node, k) => (node as Record<string, unknown> | undefined)?.[k], ko)
  if (typeof v !== 'string') return key
  return v.replace(/\{\{(\w+)\}\}/g, (_, name) => String(vars?.[name] ?? ''))
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: koText, i18n: { language: 'ko' } })
}))
vi.mock('../components/Layout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
}))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { uid: 'me' }, appUser: state.appUser })
}))
vi.mock('../contexts/ProjectContext', () => ({
  useProject: () => ({ currentProject: state.project, loading: state.projectsLoading })
}))
vi.mock('../hooks/queries/useRequests', () => ({
  useMyRequests: () => ({ data: state.mine, isLoading: false }),
  useInfiniteMyRequests: () => ({
    data: { pages: [{ items: state.page }] },
    isLoading: false,
    isFetching: false,
    error: null,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn()
  }),
  useCancelRequest: () => ({ mutate: state.cancel, isPending: false }),
  useOwnResubmission: () => ({ data: null, isLoading: false }),
  useRequestsByStatus: (...args: unknown[]) => {
    state.calls.open.push(args)
    return { data: state.open, isLoading: false }
  },
  useApprovedRequests: (...args: unknown[]) => {
    state.calls.approved.push(args)
    return { data: state.approved, isLoading: false }
  }
}))
vi.mock('../hooks/queries/useSignupRequest', () => ({
  useJoinRequests: (...args: unknown[]) => {
    state.calls.joins.push(args)
    return { data: state.joins, isLoading: false }
  }
}))
vi.mock('../hooks/useBudgetUsage', () => ({ useBudgetUsage: () => state.budget }))

const completeUser = {
  uid: 'me',
  systemRole: 'member',
  displayName: '김신영',
  bankName: 'KB',
  bankAccount: '123',
  bankBookPath: 'x',
  signature: 'sig'
}

let seq = 0
function req(partial: Partial<PaymentRequest> & { by?: string }): PaymentRequest {
  const { by = 'other', ...rest } = partial
  seq += 1
  return {
    id: `r${seq}`,
    status: 'pending',
    committee: 'operations',
    date: '2026-12-01',
    items: [{ description: '간식', amount: 1000, budgetCode: 1 }],
    totalAmount: 10_000,
    originalRequestId: null,
    requestedBy: { uid: by, name: by, email: `${by}@x` },
    ...rest
  } as PaymentRequest
}

function asRole(role: string, extra: Record<string, unknown> = {}) {
  state.project = {
    id: 'p1',
    name: '2026 여름 대회',
    directorApprovalThreshold: 600_000,
    memberRoles: { me: role },
    budgetConfig: { totalBudget: 1_000_000, byCode: {} },
    ...extra
  }
}

function renderHome() {
  return render(
    <ToastProvider>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </ToastProvider>
  )
}

const tasks = () => screen.queryByRole('region', { name: ko.home.tasksTitle })

beforeEach(() => {
  state.appUser = { ...completeUser }
  state.projectsLoading = false
  state.mine = []
  state.page = []
  state.cancel = vi.fn()
  state.open = []
  state.approved = []
  state.joins = []
  state.budget = null
  state.calls = { open: [], approved: [], joins: [] }
  asRole('user')
})

describe('HomePage', () => {
  it('greets the user with the conference name', () => {
    renderHome()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('김신영')
    expect(screen.getByText('2026 여름 대회')).toBeInTheDocument()
  })

  it('shows its own skeleton while the conference list loads', () => {
    state.projectsLoading = true
    renderHome()
    expect(screen.getByTestId('home-skeleton')).toBeInTheDocument()
  })

  it('gives a plain member the new-request button and their requests only', () => {
    state.open = [req({})]
    state.budget = { percent: 40, warning: false, exceeded: false }
    renderHome()
    expect(screen.getByRole('button', { name: ko.myRequests.newRequest })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: ko.home.mineTitle })).toBeInTheDocument()
    expect(tasks()).toBeNull()
    expect(screen.queryByRole('region', { name: ko.home.budgetTitle })).toBeNull()
    // A member may not list other people's requests: the staff queries stay off.
    expect(
      state.calls.open.every(
        (a) => (a as [unknown, unknown, { enabled: boolean }])[2]?.enabled === false
      )
    ).toBe(true)
    expect(state.calls.approved.every((a) => (a as unknown[])[0] === undefined)).toBe(true)
    expect(state.calls.joins.every((a) => (a as unknown[])[0] === undefined)).toBe(true)
  })

  it('shows finance_ops the pending requests of their committee', () => {
    asRole('finance_ops')
    state.open = [
      req({ committee: 'operations' }),
      req({ committee: 'operations' }),
      req({ committee: 'preparation' }),
      req({ status: 'reviewed' })
    ]
    renderHome()
    const review = within(tasks()!).getByRole('link', { name: /검토 대기/ })
    expect(review).toHaveAttribute('href', '/admin/requests?status=pending')
    expect(review).toHaveTextContent('2')
    expect(within(tasks()!).queryByText(ko.home.tasks.approve)).toBeNull()
  })

  it('shows an approver only what they may approve', () => {
    asRole('approver_ops', { directorApprovalThreshold: 100_000 })
    state.open = [
      req({ status: 'reviewed', totalAmount: 50_000 }),
      req({ status: 'reviewed', totalAmount: 150_000 }),
      req({ status: 'reviewed', totalAmount: 50_000, committee: 'preparation' })
    ]
    renderHome()
    const approve = within(tasks()!).getByRole('link', { name: /승인 대기/ })
    expect(approve).toHaveAttribute('href', '/admin/requests?status=reviewed')
    expect(approve).toHaveTextContent('1')
  })

  it('shows a conference admin the join requests', () => {
    asRole('admin')
    state.joins = [{ uid: 'a' }, { uid: 'b' }]
    renderHome()
    const join = within(tasks()!).getByRole('link', { name: /가입 요청/ })
    expect(join).toHaveAttribute('href', '/admin/users')
    expect(join).toHaveTextContent('2')
  })

  it('says there is nothing to do when every count is zero', () => {
    asRole('finance_prep')
    renderHome()
    expect(within(tasks()!).getByText(ko.home.noTasks)).toBeInTheDocument()
  })

  it('points to 내 설정 when the bankbook is missing', () => {
    state.appUser = { ...completeUser, bankBookPath: undefined }
    renderHome()
    const notice = screen.getByRole('note')
    expect(notice).toHaveTextContent(ko.onboarding.steps.bankbook)
    expect(within(notice).getByRole('link')).toHaveAttribute('href', '/profile')
  })

  it('shows the budget only to roles that see the dashboard', () => {
    state.budget = { percent: 42, warning: false, exceeded: false }
    asRole('approver_ops')
    const { unmount } = renderHome()
    expect(screen.queryByRole('region', { name: ko.home.budgetTitle })).toBeNull()
    unmount()

    asRole('finance_prep')
    renderHome()
    const budget = screen.getByRole('region', { name: ko.home.budgetTitle })
    expect(budget).toHaveTextContent('42%')
    expect(within(budget).getByRole('link')).toHaveAttribute('href', '/admin/dashboard')
  })

  it('totals the viewer’s requests by stage, USD apart', () => {
    state.mine = [
      req({ by: 'me', status: 'pending', totalAmount: 10_000 }),
      req({ by: 'me', status: 'reviewed', totalAmount: 20_000 }),
      req({ by: 'me', status: 'approved', totalAmount: 30_000 }),
      req({ by: 'me', status: 'settled', totalAmount: 40_000, totalAmountUsd: 12.5 }),
      req({ by: 'me', status: 'rejected', totalAmount: 5_000 }),
      req({ by: 'me', status: 'cancelled', totalAmount: 999_000 })
    ]
    renderHome()
    const mine = screen.getByRole('region', { name: ko.home.mineTitle })
    expect(within(mine).getByTestId('total-requested')).toHaveTextContent('₩105,000')
    expect(within(mine).getByTestId('total-requested')).toHaveTextContent('$12.50')
    expect(within(mine).getByTestId('stage-inProgress')).toHaveTextContent('₩30,000')
    expect(within(mine).getByTestId('stage-inProgress')).toHaveTextContent('2건')
    expect(within(mine).getByTestId('stage-approved')).toHaveTextContent('₩30,000')
    expect(within(mine).getByTestId('stage-settled')).toHaveTextContent('₩40,000')
    expect(within(mine).getByTestId('stage-settled')).toHaveTextContent('$12.50')
    expect(within(mine).getByTestId('stage-rejected')).toHaveTextContent('1건')
  })

  it('holds the full list of the viewer’s requests with the status filter', () => {
    state.mine = [req({ by: 'me' })]
    state.page = Array.from({ length: 7 }, (_, i) =>
      req({ by: 'me', status: 'approved', date: `2026-11-0${i + 1}` })
    )
    renderHome()
    const mine = screen.getByRole('region', { name: ko.home.mineTitle })
    expect(mine).toHaveAttribute('id', 'my-requests')
    expect(
      within(mine)
        .getAllByRole('tab')
        .map((tab) => tab.textContent)
    ).toContain(ko.status.settled)
    expect(within(mine).getAllByText('2026-11-07').length).toBeGreaterThan(0)
    expect(within(mine).getAllByText('2026-11-01').length).toBeGreaterThan(0)
    expect(screen.queryByRole('link', { name: '전체 보기' })).toBeNull()
  })

  it('cancels a pending request from the list after confirming', () => {
    state.mine = [req({ by: 'me' })]
    state.page = [req({ id: 'p-1', by: 'me', status: 'pending' })]
    renderHome()
    fireEvent.click(screen.getAllByRole('button', { name: ko.approval.cancelRequest })[0])
    fireEvent.click(screen.getByRole('button', { name: ko.common.confirm }))
    expect(state.cancel).toHaveBeenCalledWith(
      { requestId: 'p-1', projectId: 'p1' },
      expect.anything()
    )
  })

  it('shows the empty state and no totals when there are no requests', () => {
    renderHome()
    expect(screen.getByText(ko.myRequests.noRequests)).toBeInTheDocument()
    expect(screen.queryByTestId('total-requested')).toBeNull()
  })
})
