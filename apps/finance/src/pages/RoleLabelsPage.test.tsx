import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ko from '../locales/ko.json'
import { GUIDE_ROLES, GUIDE_STAGES, stageActive } from '../lib/usageGuide'
import { ROLE_KEYS } from '../lib/roleNames'
import RoleLabelsPage from './RoleLabelsPage'

const state = vi.hoisted(() => ({
  system: 'super_admin' as string,
  labels: {} as Record<string, Record<string, string>> | undefined,
  project: { id: 'p1', name: '2026 대회', directorApprovalThreshold: 600000 } as Record<
    string,
    unknown
  > | null,
  save: vi.fn(),
  toast: vi.fn()
}))

function lookup(key: string): string {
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
  useProject: () => ({ currentProject: state.project })
}))
vi.mock('../hooks/queries/useRoleLabels', () => ({
  ROLE_LABEL_MAX_LENGTH: 20,
  useRoleLabels: () => ({ data: state.labels, isLoading: state.labels === undefined }),
  useSaveRoleLabels: () => ({ mutateAsync: state.save, isPending: false })
}))
vi.mock('../components/settings/UnsavedChangesGuard', () => ({
  default: ({ when }: { when: boolean }) => (when ? <p>guard-armed</p> : null)
}))
vi.mock('trust-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('trust-ui-react')>()),
  useToast: () => ({ toast: state.toast })
}))

beforeEach(() => {
  state.system = 'super_admin'
  state.labels = {}
  state.project = { id: 'p1', name: '2026 대회', directorApprovalThreshold: 600000 }
  state.save = vi.fn().mockResolvedValue(undefined)
  state.toast = vi.fn()
})

const page = () => (
  <MemoryRouter initialEntries={['/super-admin/roles']}>
    <Routes>
      <Route path="/" element={<p>home</p>} />
      <Route path="/super-admin/roles" element={<RoleLabelsPage />} />
    </Routes>
  </MemoryRouter>
)

function renderPage() {
  return render(page())
}

function row(key: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(`[data-role="${key}"]`)
  if (!el) throw new Error(`no row for ${key}`)
  return el
}
const koInput = (key: string) => within(row(key)).getByLabelText('한국어') as HTMLInputElement
const enInput = (key: string) => within(row(key)).getByLabelText('English') as HTMLInputElement
const saveButton = () => screen.getByRole('button', { name: '저장' })

describe('RoleLabelsPage', () => {
  it('sends anyone but a super admin home', () => {
    state.system = 'admin'
    renderPage()
    expect(screen.getByText('home')).toBeInTheDocument()
    expect(document.querySelector('[data-role]')).toBeNull()
  })

  it('lists all 10 roles with ko/en inputs, custom names filled and defaults as placeholders', () => {
    state.labels = { ko: { executive: '조직위원장' }, en: { executive: 'Chair' } }
    renderPage()
    expect(document.querySelectorAll('[data-role]')).toHaveLength(10)
    for (const key of ROLE_KEYS) {
      expect(koInput(key).placeholder).toBe((ko.role as Record<string, string>)[key])
    }
    expect(koInput('executive').value).toBe('조직위원장')
    expect(enInput('executive').value).toBe('Chair')
    expect(koInput('user').value).toBe('')
    expect(enInput('user').placeholder).toBe('User')
    expect(within(row('executive')).getByText('기본: 대회장')).toBeInTheDocument()
    expect(within(row('user')).queryByText(/^기본:/)).toBeNull()
  })

  it('counts characters only near the 20-character limit and never accepts more', () => {
    renderPage()
    expect(koInput('user').maxLength).toBe(-1)
    expect(within(row('user')).queryByText(/\/20/)).toBeNull()
    fireEvent.change(koInput('user'), { target: { value: '가'.repeat(25) } })
    expect(koInput('user').value).toBe('가'.repeat(20))
    expect(koInput('user').maxLength).toBe(20)
  })

  it('keeps a trailing space as typed without counting it as a change', () => {
    state.labels = { ko: { admin: '운영자' }, en: {} }
    renderPage()
    fireEvent.change(koInput('admin'), { target: { value: '운영자 ' } })
    expect(koInput('admin').value).toBe('운영자 ')
    expect(saveButton()).toBeDisabled()
    expect(screen.queryByText('guard-armed')).toBeNull()
    fireEvent.change(koInput('admin'), { target: { value: '운영자 팀' } })
    expect(koInput('admin').value).toBe('운영자 팀')
    expect(saveButton()).toBeEnabled()
  })

  it('offers 기본값으로 only on rows that differ from the default', () => {
    state.labels = { ko: { executive: '조직위원장', user: '일반 사용자' }, en: {} }
    renderPage()
    expect(within(row('executive')).getByRole('button', { name: '기본값으로' })).toBeTruthy()
    expect(within(row('user')).queryByRole('button', { name: '기본값으로' })).toBeNull()
    expect(within(row('admin')).queryByRole('button', { name: '기본값으로' })).toBeNull()
    fireEvent.change(enInput('admin'), { target: { value: 'Host' } })
    expect(within(row('admin')).getByRole('button', { name: '기본값으로' })).toBeTruthy()
  })

  it('keeps names saved elsewhere meanwhile for roles left untouched', async () => {
    state.labels = { ko: { admin: '운영자' }, en: {} }
    const { rerender } = renderPage()
    fireEvent.change(koInput('executive'), { target: { value: '조직위원장' } })
    // Another tab saves a new admin name while this page has unsaved edits.
    state.labels = { ko: { admin: '대회 운영팀' }, en: { user: 'Member' } }
    rerender(page())
    expect(koInput('admin').value).toBe('대회 운영팀')
    fireEvent.click(saveButton())
    await waitFor(() =>
      expect(state.save).toHaveBeenCalledWith({
        ko: { executive: '조직위원장', admin: '대회 운영팀' },
        en: { user: 'Member' }
      })
    )
  })

  it('disables 모두 기본값으로, the inputs and per-row resets while saving', async () => {
    let finish: () => void = () => {}
    state.labels = { ko: { admin: '운영자' }, en: {} }
    state.save = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
    renderPage()
    const resetAll = screen.getByRole('button', { name: '모두 기본값으로' })
    expect(resetAll).toBeEnabled()
    fireEvent.change(koInput('user'), { target: { value: '신청자' } })
    fireEvent.click(saveButton())
    await waitFor(() => expect(resetAll).toBeDisabled())
    expect(koInput('user')).toBeDisabled()
    expect(enInput('admin')).toBeDisabled()
    expect(within(row('admin')).getByRole('button', { name: '기본값으로' })).toBeDisabled()
    finish()
    await waitFor(() => expect(resetAll).toBeEnabled())
  })

  it('shows the default beside a changed name and renames the row heading live', () => {
    renderPage()
    fireEvent.change(koInput('finance_prep'), { target: { value: '재정 총괄' } })
    expect(within(row('finance_prep')).getByText('기본: 준비위 재정(총괄)')).toBeInTheDocument()
    expect(within(row('finance_prep')).getByRole('heading', { name: '재정 총괄' })).toBeTruthy()
    expect(screen.getByText('guard-armed')).toBeInTheDocument()
  })

  it('saves the whole doc trimmed, and only when something changed', async () => {
    state.labels = { ko: { admin: '운영자' }, en: {} }
    renderPage()
    expect(saveButton()).toBeDisabled()
    fireEvent.change(koInput('executive'), { target: { value: '  조직위원장 ' } })
    fireEvent.change(enInput('executive'), { target: { value: ' Chair' } })
    fireEvent.click(saveButton())
    await waitFor(() =>
      expect(state.save).toHaveBeenCalledWith({
        ko: { executive: '조직위원장', admin: '운영자' },
        en: { executive: 'Chair' }
      })
    )
    await waitFor(() =>
      expect(state.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'success' }))
    )
  })

  it('reports a failed save', async () => {
    state.save = vi.fn().mockRejectedValue(new Error('denied'))
    renderPage()
    fireEvent.change(koInput('user'), { target: { value: '신청자' } })
    fireEvent.click(saveButton())
    await waitFor(() =>
      expect(state.toast).toHaveBeenCalledWith({
        variant: 'danger',
        message: ko.roleLabels.saveFailed
      })
    )
  })

  it('clears one role with 기본값으로', async () => {
    state.labels = { ko: { executive: '조직위원장', admin: '운영자' }, en: { executive: 'Chair' } }
    renderPage()
    fireEvent.click(within(row('executive')).getByRole('button', { name: '기본값으로' }))
    expect(koInput('executive').value).toBe('')
    expect(enInput('executive').value).toBe('')
    expect(koInput('admin').value).toBe('운영자')
    fireEvent.click(saveButton())
    await waitFor(() =>
      expect(state.save).toHaveBeenCalledWith({ ko: { admin: '운영자' }, en: {} })
    )
  })

  it('resets every name after confirming, saving right away', async () => {
    state.labels = { ko: { executive: '조직위원장' }, en: { user: 'Member' } }
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '모두 기본값으로' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/바로 저장합니다/)).toBeInTheDocument()
    expect(state.save).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: '모두 기본값으로' }))
    await waitFor(() => expect(state.save).toHaveBeenCalledWith({ ko: {}, en: {} }))
    await waitFor(() =>
      expect(state.toast).toHaveBeenCalledWith({
        variant: 'success',
        message: ko.roleLabels.resetAllDone
      })
    )
  })

  it('shows what each role can do, derived from the permission code', () => {
    renderPage()
    for (const role of GUIDE_ROLES) {
      const r = row(role)
      for (const stage of GUIDE_STAGES) {
        const chip = r.querySelector(`[data-stage="${stage}"]`)
        expect(chip?.getAttribute('data-active')).toBe(String(stageActive(role, stage)))
      }
    }
    expect(within(row('approver_ops')).getByText('운영위 600,000원 이하')).toBeInTheDocument()
    expect(
      within(row('executive')).getByText('운영위 · 준비위, 금액 제한 없음')
    ).toBeInTheDocument()
    expect(within(row('finance_ops')).getByText('운영위')).toBeInTheDocument()
    expect(within(row('finance_prep')).getByText(/영수증 관리/)).toBeInTheDocument()
    expect(within(row('user')).getByText('추가 화면 없음')).toBeInTheDocument()
    expect(within(row('super_admin')).getByText('모든 대회에서 관리자 권한')).toBeInTheDocument()
    expect(row('super_admin').querySelector('[data-stage]')).toBeNull()
  })

  it('uses the current conference threshold, else the default', () => {
    state.project = { id: 'p1', name: '2026 대회', directorApprovalThreshold: 1000000 }
    const { unmount } = renderPage()
    expect(within(row('approver_prep')).getByText('준비위 1,000,000원 이하')).toBeInTheDocument()
    unmount()
    state.project = null
    renderPage()
    expect(within(row('approver_prep')).getByText('준비위 600,000원 이하')).toBeInTheDocument()
  })
})
