import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Menu } from 'trust-ui-react'
import { ChevronDownIcon } from '../Icons'

export function RoleBadge({ role }: { role: string }) {
  const { t } = useTranslation()
  if (role === 'user') return null
  return (
    <Badge variant="subtle" color="primary" size="sm">
      {t(`role.${role}`)}
    </Badge>
  )
}

export default function UserMenu({
  userName,
  role,
  onLogout
}: {
  userName: string | undefined
  role: string
  onLogout: () => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()

  return (
    <Menu>
      <Menu.Trigger>
        <Button variant="ghost" size="sm" endIcon={<ChevronDownIcon className="h-3.5 w-3.5" />}>
          <span className="flex max-w-[220px] items-center gap-1.5">
            <span className="truncate text-white/85">{userName}</span>
            <RoleBadge role={role} />
          </span>
        </Button>
      </Menu.Trigger>
      <Menu.Content align="end">
        <Menu.Item onClick={() => navigate('/profile')}>{t('project.personalSettings')}</Menu.Item>
        <Menu.Item onClick={() => navigate('/guide')}>{t('usageGuide.navLabel')}</Menu.Item>
        <Menu.Divider />
        <Menu.Item danger onClick={onLogout}>
          {t('nav.logout')}
        </Menu.Item>
      </Menu.Content>
    </Menu>
  )
}
