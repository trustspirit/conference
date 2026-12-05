import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Layout from './Layout'
import type { Navigation } from './shell/navigation'

const state = vi.hoisted(() => ({ nav: null as unknown as Navigation }))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k })
}))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ logout: vi.fn() }) }))
vi.mock('../contexts/ProjectContext', () => ({ useProject: () => ({ currentProject: null }) }))
vi.mock('./shell/navigation', () => ({ useNavigation: () => state.nav }))
vi.mock('./ProjectSelector', () => ({ default: () => null }))
vi.mock('./DeletedProjectsBanner', () => ({ default: () => null }))
vi.mock('./chat/FloatingChatButton', () => ({ default: () => null }))
vi.mock('./shell/UserMenu', () => ({ default: () => null }))
vi.mock('./shell/MobileNavDrawer', () => ({ default: () => null }))

function renderLayout(
  management: Navigation['management'],
  admin: Navigation['admin'] = [],
  activePath = ''
) {
  state.nav = {
    home: { to: '/', label: 'nav.home' },
    admin,
    management,
    userName: 'Ann',
    displayRole: 'admin',
    isActive: (path) => path === activePath
  }
  return render(
    <MemoryRouter>
      <Layout>page</Layout>
    </MemoryRouter>
  )
}

describe('Layout masthead', () => {
  it('has no settings gear; 대회 설정 sits in the 관리 menu', () => {
    renderLayout([{ to: '/settings', label: 'conference-settings' }])
    expect(screen.queryByRole('link', { name: 'nav.settings' })).toBeNull()
    expect(document.querySelector('a[href="/settings"]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /nav\.management/ }))
    expect(screen.getByRole('menuitem', { name: 'conference-settings' })).toBeInTheDocument()
  })

  it('gives a plain member the brand and a 홈 link, both going home, and no staff pages', () => {
    renderLayout([], [], '/')
    expect(screen.getByRole('link', { name: 'app.title' })).toHaveAttribute('href', '/')
    const nav = screen.getByTestId('desktop-nav')
    expect(within(nav).getAllByRole('link')).toHaveLength(1)
    expect(within(nav).getByRole('link', { name: 'nav.home' })).toHaveAttribute(
      'aria-current',
      'page'
    )
    expect(document.querySelector('a[href="/my-requests"], a[href="/request/new"]')).toBeNull()
  })

  it('puts 홈 first, before the staff pages, active only on its own page', () => {
    renderLayout([], [{ to: '/admin/requests', label: 'manage' }], '/admin/requests')
    const links = within(screen.getByTestId('desktop-nav')).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/', '/admin/requests'])
    expect(links[0]).not.toHaveAttribute('aria-current')
  })

  it('pins count badges out of flow so they move nothing when they arrive', () => {
    renderLayout([{ to: '/admin/users', label: 'members', badge: 3 }])
    const badges = screen.getAllByText('3')
    expect(badges.length).toBeGreaterThan(0)
    badges
      .filter((b) => !b.closest('[role="menu"]'))
      .forEach((b) => expect(b).toHaveClass('finance-count-badge--floating'))
  })

  it('sets the super admin pages apart with a divider', () => {
    renderLayout([
      { to: '/admin/users', label: 'members' },
      { to: '/settings', label: 'conference-settings' },
      { to: '/super-admin/users', label: 'signups', system: true },
      { to: '/super-admin/roles', label: 'role-names', system: true }
    ])
    fireEvent.click(screen.getByRole('button', { name: /nav\.management/ }))
    const menu = screen.getByRole('menu')
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((m) => m.textContent)
    ).toEqual(['members', 'conference-settings', 'signups', 'role-names'])
    expect(within(menu).getAllByRole('separator')).toHaveLength(1)
  })
})
