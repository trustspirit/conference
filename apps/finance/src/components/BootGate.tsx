import { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import SessionCheck from './SessionCheck'
import MastheadPlaceholder from './shell/MastheadPlaceholder'
import LoadErrorBanner from './LoadErrorBanner'
import TextLink from './TextLink'

function UserDocError() {
  const { t } = useTranslation()
  const { retryUserDoc, logout } = useAuth()
  return (
    <div className="finance-app-bg min-h-dvh">
      <MastheadPlaceholder />
      <div className="mx-auto max-w-md space-y-4 px-4 pt-24">
        <LoadErrorBanner onRetry={retryUserDoc} retrying={false} />
        <TextLink onClick={() => void logout()}>{t('common.logout')}</TextLink>
      </div>
    </div>
  )
}

/** Holds the session check until the session, user doc and projects say where the user goes. */
export default function BootGate({ children }: { children: ReactNode }) {
  const { user, appUser, loading, userDocError } = useAuth()
  const { loading: projectsLoading } = useProject()
  if (user && !appUser && userDocError) return <UserDocError />
  if (loading || (user && (!appUser || projectsLoading))) return <SessionCheck />
  return <>{children}</>
}
