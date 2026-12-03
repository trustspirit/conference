import { useTranslation } from 'react-i18next'
import { Badge } from 'trust-ui-react'
import type { AppUser } from '../../types'
import { userDisplayName } from './userHelpers'

export default function UserIdentity({
  user,
  isMe = false,
  pending = false,
  secondary
}: {
  user: Pick<AppUser, 'displayName' | 'name' | 'email'>
  isMe?: boolean
  pending?: boolean
  secondary?: string
}) {
  const { t } = useTranslation()
  const showLegalName = !!user.displayName && !!user.name && user.displayName !== user.name
  return (
    <div className="min-w-0">
      <p className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-finance-text">
        <span className="truncate">{userDisplayName(user)}</span>
        {showLegalName && (
          <span className="shrink-0 text-xs font-normal text-finance-muted">({user.name})</span>
        )}
        {isMe && <span className="shrink-0 text-xs text-finance-primary">{t('users.me')}</span>}
        {pending && (
          <Badge variant="subtle" color="warning" size="sm" className="shrink-0">
            {t('members.pendingBadge')}
          </Badge>
        )}
      </p>
      <p className="truncate text-xs text-finance-muted">
        {user.email}
        {secondary ? ` · ${secondary}` : ''}
      </p>
    </div>
  )
}
