import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ko from '../locales/ko.json'
import type { PaymentRequest } from '../types'
import SettlementPage from './SettlementPage'

const state = vi.hoisted(() => ({ requests: [] as unknown[] }))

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
  useAuth: () => ({ user: { uid: 'admin' }, appUser: { name: 'Admin', email: 'a@x' } })
}))
vi.mock('../contexts/ProjectContext', () => ({
  useProject: () => ({ currentProject: { id: 'p1' } })
}))
vi.mock('../hooks/useProjectRole', () => ({ useProjectRole: () => 'finance' }))
vi.mock('../lib/roles', () => ({ canSeeCommitteeRequests: () => true }))
vi.mock('../hooks/queries/useRequests', () => ({
  useApprovedRequests: () => ({ data: state.requests, isLoading: false }),
  useForceRejectRequest: () => ({ mutate: vi.fn(), isPending: false })
}))
vi.mock('../hooks/queries/useSettlements', () => ({
  useCreateSettlement: () => ({ mutateAsync: vi.fn() })
}))
vi.mock('../hooks/queries/useUsers', () => ({ useUser: () => ({ data: null }) }))
vi.mock('@conference/firebase', () => ({ db: {} }))
vi.mock('trust-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('trust-ui-react')>()),
  useToast: () => ({ toast: vi.fn() })
}))
vi.mock('../hooks/useBudgetUsage', () => ({ useBudgetUsage: () => null }))
vi.mock('../components/settings/UnsavedChangesGuard', () => ({
  default: ({ when }: { when: boolean }) => (when ? <p>guard-armed</p> : null)
}))

const request = (id: string, payee: string) =>
  ({
    id,
    payee,
    date: '2026-01-01',
    committee: 'operations',
    session: 'S',
    items: [],
    receipts: [],
    totalAmount: 1000,
    requestedBy: { uid: id, name: payee, email: `${id}@x` }
  }) as unknown as PaymentRequest

beforeEach(() => {
  state.requests = [request('r1', 'Kim'), request('r2', 'Lee')]
})

function startReview() {
  render(
    <MemoryRouter>
      <SettlementPage />
    </MemoryRouter>
  )
  fireEvent.click(screen.getAllByRole('checkbox', { name: ko.settlement.selectAll })[0])
  fireEvent.click(screen.getByRole('button', { name: '정산 검토 시작 (2건)' }))
}

const include = () => fireEvent.click(screen.getByRole('button', { name: '포함 확정' }))

describe('SettlementPage review', () => {
  it('arms the leave guard once a request is included', () => {
    startReview()
    expect(screen.queryByText('guard-armed')).toBeNull()
    include()
    expect(screen.getByText('guard-armed')).toBeInTheDocument()
  })

  it('이전 returns to the previous request and undoes its inclusion', () => {
    startReview()
    expect(screen.queryByRole('button', { name: '이전' })).toBeNull()
    include()
    expect(screen.getByRole('heading', { name: 'Lee' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '이전' }))
    expect(screen.getByRole('heading', { name: 'Kim' })).toBeInTheDocument()
    expect(screen.queryByText('guard-armed')).toBeNull()
  })
})
