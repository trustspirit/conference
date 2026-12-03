import { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from 'trust-ui-react'
import { useAuth } from '../contexts/AuthContext'
import BrandShell from './BrandShell'

/** Frame for the states before a user has a project to work in. */
export default function ProjectEntryShell({
  title,
  description,
  children
}: {
  title: string
  description: string
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const { logout, appUser } = useAuth()
  return (
    <BrandShell
      title={title}
      description={description}
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-xs text-finance-muted">{appUser?.email}</p>
          <Button variant="ghost" size="sm" onClick={logout}>
            {t('common.logout')}
          </Button>
        </div>
      }
    >
      {children}
    </BrandShell>
  )
}
