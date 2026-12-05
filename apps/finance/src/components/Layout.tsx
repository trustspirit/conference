import { Fragment, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button, IconButton, Menu } from 'trust-ui-react'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { isProjectClosed } from '../lib/projectClosed'
import ProjectSelector from './ProjectSelector'
import ProjectClosedNotice from './ProjectClosedNotice'
import DeletedProjectsBanner from './DeletedProjectsBanner'
import { MenuIcon, ChevronDownIcon } from './Icons'
import CountBadge from './CountBadge'
import FloatingChatButton from './chat/FloatingChatButton'
import UserMenu from './shell/UserMenu'
import MobileNavDrawer from './shell/MobileNavDrawer'
import NewRequestAction from './shell/NewRequestAction'
import { useNavigation, type NavItem } from './shell/navigation'

function NavLinks({ items, isActive }: { items: NavItem[]; isActive: (path: string) => boolean }) {
  return items.map((item) => (
    <Link
      key={item.to}
      to={item.to}
      aria-current={isActive(item.to) ? 'page' : undefined}
      className="finance-masthead-link flex items-center whitespace-nowrap rounded-md px-3 py-1.5 text-sm"
    >
      {item.label}
      <CountBadge count={item.badge} className="ml-1.5" />
    </Link>
  ))
}

function NavMenu({
  label,
  items,
  isActive
}: {
  label: string
  items: NavItem[]
  isActive: (path: string) => boolean
}) {
  const navigate = useNavigate()
  const hasActive = items.some((item) => isActive(item.to))
  const pending = items.reduce((sum, item) => sum + (item.badge ?? 0), 0)
  return (
    <Menu>
      <Menu.Trigger>
        <Button
          variant="ghost"
          size="sm"
          aria-current={hasActive ? 'page' : undefined}
          className={`finance-masthead-link ${hasActive ? '' : 'font-normal'}`}
          endIcon={<ChevronDownIcon className="h-3.5 w-3.5" />}
        >
          {label}
          <CountBadge count={pending} className="ml-1.5" />
        </Button>
      </Menu.Trigger>
      <Menu.Content>
        {items.map((item, i) => (
          <Fragment key={item.to}>
            {item.system && i > 0 && !items[i - 1].system && <Menu.Divider />}
            <Menu.Item
              onClick={() => navigate(item.to)}
              className={isActive(item.to) ? 'font-semibold text-finance-primary' : undefined}
            >
              <span className="flex w-full items-center justify-between gap-3">
                {item.label}
                <CountBadge count={item.badge} className="ml-1.5" />
              </span>
            </Menu.Item>
          </Fragment>
        ))}
      </Menu.Content>
    </Menu>
  )
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const { logout } = useAuth()
  const { t } = useTranslation()
  const { currentProject } = useProject()
  const nav = useNavigation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <div className="min-h-screen finance-app-bg">
      <nav className="finance-masthead fixed top-0 left-0 right-0 z-40 print:hidden">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to="/"
              className="truncate text-[1.0625rem] font-bold tracking-[-0.01em] text-white"
            >
              {t('app.title')}
            </Link>
            <div className="hidden sm:block">
              <ProjectSelector onMasthead />
            </div>
          </div>

          {(nav.admin.length > 0 || nav.management.length > 0) && (
            <div data-testid="staff-nav" className="hidden items-center gap-1 lg:flex">
              <NavLinks items={nav.admin} isActive={nav.isActive} />
              {nav.management.length > 0 && (
                <NavMenu
                  label={t('nav.management')}
                  items={nav.management}
                  isActive={nav.isActive}
                />
              )}
            </div>
          )}

          <div className="flex shrink-0 items-center gap-2">
            <NewRequestAction />
            <div className="hidden items-center gap-1 lg:flex">
              <UserMenu userName={nav.userName} role={nav.displayRole} onLogout={logout} />
            </div>

            <div className="flex items-center gap-1 lg:hidden">
              <CountBadge
                count={[...nav.admin, ...nav.management].reduce((n, i) => n + (i.badge ?? 0), 0)}
              />
              <IconButton
                shape="pill"
                label={t('nav.menu')}
                icon={<MenuIcon className="h-5 w-5" />}
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen(true)}
              />
            </div>
          </div>
        </div>
      </nav>
      <MobileNavDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        nav={nav}
        onLogout={logout}
      />
      <main className="mx-auto mt-14 max-w-6xl px-3 pb-24 pt-4 sm:px-4 sm:pt-6 print:mt-0 print:pb-0">
        <DeletedProjectsBanner className="mb-4" />
        {isProjectClosed(currentProject) && <ProjectClosedNotice className="mb-4" />}
        {children}
      </main>
      <FloatingChatButton />
    </div>
  )
}
