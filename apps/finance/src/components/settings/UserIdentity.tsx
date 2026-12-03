import { useTranslation } from 'react-i18next'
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
          <span className="shrink-0 rounded-sm bg-finance-warning-bg px-1.5 text-[0.6875rem] font-medium leading-[1.125rem] text-finance-warning">
            {t('members.pendingBadge')}
          </span>
        )}
      </p>
      <p className="truncate text-xs text-finance-muted">
        {user.email}
        {secondary ? ` · ${secondary}` : ''}
      </p>
    </div>
  )
}
