import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import MobileNavDrawer from './MobileNavDrawer'
import type { Navigation } from './navigation'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k })
}))
vi.mock('../ProjectSelector', () => ({ default: () => null }))

const nav: Navigation = {
  home: { to: '/', label: 'nav.home' },
  admin: [{ to: '/admin/requests', label: 'requests' }],
  management: [
    { to: '/admin/users', label: 'members' },
    { to: '/settings', label: 'conference-settings' },
    { to: '/admin/receipts', label: 'receipts' },
    { to: '/admin/archived-reports', label: 'archive', system: true },
    { to: '/super-admin/users', label: 'signups', system: true },
    { to: '/super-admin/roles', label: 'role-names', system: true }
  ],
  userName: 'Ann',
  displayRole: 'super_admin',
  isActive: () => false
}

function renderDrawer(n: Navigation = nav) {
  return render(
    <MemoryRouter>
      <MobileNavDrawer open onClose={() => {}} nav={n} onLogout={() => {}} />
    </MemoryRouter>
  )
}

describe('MobileNavDrawer', () => {
  it('lists conference settings in the 관리 group, in menu order, with super admin pages set apart', () => {
    renderDrawer()
    const links = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(links).toEqual([
      '/',
      '/admin/requests',
      '/admin/users',
      '/settings',
      '/admin/receipts',
      '/admin/archived-reports',
      '/super-admin/users',
      '/super-admin/roles',
      '/profile',
      '/guide'
    ])
    const divider = document.querySelector('hr')
    expect(divider).not.toBeNull()
    expect(divider?.nextElementSibling?.getAttribute('href')).toBe('/admin/archived-reports')
  })

  it('has no divider when there are no super admin pages', () => {
    renderDrawer({
      ...nav,
      admin: [],
      management: [{ to: '/settings', label: 'conference-settings' }]
    })
    expect(screen.getByText('nav.management')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'conference-settings' })).toBeInTheDocument()
    expect(document.querySelector('hr')).toBeNull()
  })
})
