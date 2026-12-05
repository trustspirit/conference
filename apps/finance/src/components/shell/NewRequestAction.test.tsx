import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import NewRequestAction from './NewRequestAction'

const state = vi.hoisted(() => ({ project: {} as { closedAt?: Date | null } }))

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('../../contexts/ProjectContext', () => ({
  useProject: () => ({ currentProject: state.project })
}))
vi.mock('../../hooks/useProjectRole', () => ({ useProjectRole: () => 'user' }))

function renderAt(path: string, project: { closedAt?: Date | null } = {}) {
  state.project = project
  return render(
    <MemoryRouter initialEntries={[path]}>
      <NewRequestAction />
    </MemoryRouter>
  )
}

describe('NewRequestAction', () => {
  it('links to the request form on a non-home page', () => {
    renderAt('/settings/guide')
    expect(screen.getByRole('link', { name: 'nav.newRequest' })).toHaveAttribute(
      'href',
      '/request/new'
    )
    expect(screen.getByRole('link', { name: 'myRequests.newRequest' })).toBeInTheDocument()
  })

  it.each(['/', '/request/new'])('stays off on %s', (path) => {
    renderAt(path)
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('stays off when the conference is closed', () => {
    renderAt('/settings/guide', { closedAt: new Date() })
    expect(screen.queryByRole('link')).toBeNull()
  })
})
