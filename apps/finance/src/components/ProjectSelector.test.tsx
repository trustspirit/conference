import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ProjectSelector from './ProjectSelector'

const state = vi.hoisted(() => ({ setCurrentProject: vi.fn() }))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k })
}))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({}) }))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ appUser: { uid: 'me', systemRole: 'super_admin' } })
}))
vi.mock('../contexts/ProjectContext', () => ({
  useProject: () => ({
    currentProject: { id: 'p1', name: '2026 대회' },
    projects: [
      { id: 'p1', name: '2026 대회' },
      { id: 'p2', name: '2025 대회' }
    ],
    setCurrentProject: state.setCurrentProject
  })
}))
vi.mock('../hooks/queries/useProjects', () => ({
  useDeletedProjects: () => ({ data: [] }),
  useRestoreProject: () => ({ isPending: false })
}))
vi.mock('trust-ui-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('trust-ui-react')>()),
  useToast: () => ({ toast: vi.fn() })
}))
vi.mock('./settings/ProjectCreateForm', () => ({ default: () => null }))

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <ProjectSelector />
    </MemoryRouter>
  )

describe('ProjectSelector', () => {
  it.each(['/admin/archived-reports', '/super-admin/users', '/super-admin/roles'])(
    'shows a plain 전체 대회 label on %s',
    (path) => {
      renderAt(path)
      expect(screen.getByText('project.allConferences')).toBeInTheDocument()
      expect(screen.queryByRole('button')).toBeNull()
      expect(state.setCurrentProject).not.toHaveBeenCalled()
    }
  )

  it('shows the current conference elsewhere, with no archive entry in the menu', () => {
    renderAt('/admin/requests')
    fireEvent.click(screen.getByRole('button', { name: /2026 대회/ }))
    expect(screen.getByRole('button', { name: /2025 대회/ })).toBeInTheDocument()
    expect(screen.queryByText('archive.title')).toBeNull()
  })
})
