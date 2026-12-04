import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button, Drawer } from 'trust-ui-react'
import ProjectSelector from '../ProjectSelector'
import { RoleBadge } from './UserMenu'
import type { Navigation, NavItem } from './navigation'
import CountBadge from '../CountBadge'

function DrawerLink({
  item,
  active,
  onNavigate
}: {
  item: NavItem
  active: boolean
  onNavigate: () => void
}) {
  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center justify-between rounded-md px-3 py-2 text-sm ${
        active
          ? 'finance-nav-active font-semibold'
          : 'text-finance-body hover:bg-finance-primary-subtle'
      }`}
    >
      {item.label}
      <CountBadge count={item.badge} />
    </Link>
  )
}

function DrawerSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-4 first:mt-0">
      <p className="px-3 pb-1 text-xs font-medium text-finance-muted">{title}</p>
      {children}
    </div>
  )
}

export default function MobileNavDrawer({
  open,
  onClose,
  nav,
  onLogout
}: {
  open: boolean
  onClose: () => void
  nav: Navigation
  onLogout: () => void
}) {
  const { t } = useTranslation()
  const staffItems = [...nav.admin, ...nav.management]
  const settingsItems: NavItem[] = [
    { to: '/profile', label: t('project.personalSettings') },
    { to: '/guide', label: t('usageGuide.navLabel') }
  ]

  const renderLinks = (items: NavItem[]) =>
    items.map((item, i) => (
      <Fragment key={item.to}>
        {item.system && i > 0 && !items[i - 1].system && (
          <hr aria-hidden="true" className="mx-3 my-2 border-finance-border-soft" />
        )}
        <DrawerLink item={item} active={nav.isActive(item.to)} onNavigate={onClose} />
      </Fragment>
    ))

  return (
    <Drawer
      open={open}
      onClose={onClose}
      side="end"
      width={300}
      title={t('app.title')}
      closeLabel={t('common.close')}
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-1.5 text-sm text-finance-muted">
            <span className="truncate">{nav.userName}</span>
            <RoleBadge role={nav.displayRole} />
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0 text-finance-danger"
            onClick={onLogout}
          >
            {t('nav.logout')}
          </Button>
        </div>
      }
    >
      <div className="mb-4">
        <ProjectSelector />
      </div>
      <div className="mb-4">
        <DrawerLink
          item={{ to: '/', label: t('nav.home') }}
          active={nav.isActive('/')}
          onNavigate={onClose}
        />
      </div>
      {staffItems.length > 0 && (
        <DrawerSection title={t('nav.management')}>{renderLinks(staffItems)}</DrawerSection>
      )}
      <DrawerSection title={t('nav.settings')}>{renderLinks(settingsItems)}</DrawerSection>
    </Drawer>
  )
}
