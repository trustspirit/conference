import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ko from '../locales/ko.json'
import SettingsPage from './SettingsPage'

const { mutateAsync, toast, state } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  toast: vi.fn(),
  state: {
    visibility: undefined as 'public' | 'hidden' | undefined,
    system: 'admin' as string,
    projectRole: 'admin' as string | null
  }
}))

function koText(key: string): string {
  const v = key
    .split('.')
    .reduce<unknown>((node, k) => (node as Record<string, unknown> | undefined)?.[k], ko)
  return typeof v === 'string' ? v : key
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: koText, i18n: { language: 'ko' } })
}))
vi.mock('trust-ui-react', async (orig) => ({
  ...(await orig<typeof import('trust-ui-react')>()),
  useToast: () => ({ toast })
}))
vi.mock('../components/Layout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
}))
vi.mock('../components/settings/ProjectGeneralSettings', () => ({ default: () => null }))
vi.mock('../components/settings/ConfirmActionDialog', () => ({ default: () => null }))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ appUser: { uid: 'u1', systemRole: state.system } })
}))
vi.mock('../contexts/ProjectContext', () => ({
  useProject: () => ({
    currentProject: { id: 'p1', name: 'P1', visibility: state.visibility },
    projects: [],
    setCurrentProject: vi.fn(),
    loading: false
  })
}))
vi.mock('../hooks/useProjectRole', () => ({
  effectiveSystemRole: (u: { systemRole?: string } | null) => u?.systemRole ?? null,
  useProjectRole: () => state.projectRole
}))
vi.mock('../hooks/queries/useSettings', () => ({
  useGlobalSettings: () => ({ data: { defaultProjectId: 'other' }, isLoading: false }),
  useUpdateGlobalSettings: () => ({ mutateAsync: vi.fn(), isPending: false })
}))
vi.mock('../hooks/queries/useProjects', () => {
  const idle = () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false })
  return {
    useSoftDeleteProject: idle,
    useCloseProject: idle,
    useReopenProject: idle,
    useSetProjectVisibility: () => ({ mutateAsync, isPending: false })
  }
})

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/settings']}>
      <Routes>
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/" element={<div>home</div>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('SettingsPage project visibility', () => {
  beforeEach(() => {
    mutateAsync.mockReset()
    toast.mockReset()
    state.visibility = undefined
    state.system = 'admin'
    state.projectRole = 'admin'
  })

  it('treats a missing visibility as hidden', () => {
    renderPage()
    expect(screen.getByText('공개 범위')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '비공개' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: '공개' })).toHaveAttribute('aria-checked', 'false')
  })

  it('reflects a public project', () => {
    state.visibility = 'public'
    renderPage()
    expect(screen.getByRole('radio', { name: '공개' })).toHaveAttribute('aria-checked', 'true')
  })

  it('saves the new visibility and toasts', async () => {
    mutateAsync.mockResolvedValue(undefined)
    renderPage()
    fireEvent.click(screen.getByRole('radio', { name: '공개' }))
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ projectId: 'p1', visibility: 'public' })
    )
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith({
        variant: 'success',
        message: ko.project.visibilityChanged
      })
    )
  })

  it('shows a danger toast on failure', async () => {
    mutateAsync.mockRejectedValue(new Error('x'))
    renderPage()
    fireEvent.click(screen.getByRole('radio', { name: '공개' }))
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith({ variant: 'danger', message: ko.common.saveError })
    )
  })
})

describe('SettingsPage access', () => {
  beforeEach(() => {
    state.visibility = undefined
    state.system = 'admin'
    state.projectRole = 'admin'
  })

  it('lets a conference admin on a member account in, without default or delete', () => {
    state.system = 'member'
    renderPage()
    expect(screen.queryByText('home')).not.toBeInTheDocument()
    expect(screen.getByText(ko.project.visibilityTitle)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: ko.project.closeProject })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: ko.project.setDefault })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: ko.project.deleteProject })).not.toBeInTheDocument()
  })

  it('shows default and delete to a system admin', () => {
    renderPage()
    expect(screen.getByRole('button', { name: ko.project.setDefault })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: ko.project.deleteProject })).toBeInTheDocument()
  })

  it('sends a non-admin member home', () => {
    state.system = 'member'
    state.projectRole = 'finance_prep'
    renderPage()
    expect(screen.getByText('home')).toBeInTheDocument()
  })
})
