import { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../contexts/AuthContext'
import { onboardingStart } from '../lib/onboarding'
import SessionCheck from './SessionCheck'
import LoadErrorBanner from './LoadErrorBanner'
import TextLink from './TextLink'

/** Paths a user may open while the first-run guide is still due. */
const EXEMPT_PATHS = ['/login', '/profile', '/welcome']

function UserDocError() {
  const { t } = useTranslation()
  const { retryUserDoc, logout } = useAuth()
  return (
    <div className="finance-app-bg min-h-dvh">
      <div className="finance-masthead fixed inset-x-0 top-0 z-40 flex h-14 items-center px-4 sm:px-6">
        <span className="text-base font-bold text-white">{t('app.title')}</span>
      </div>
      <div className="mx-auto max-w-md space-y-4 px-4 pt-24">
        <LoadErrorBanner onRetry={retryUserDoc} retrying={false} />
        <TextLink onClick={() => void logout()}>{t('common.logout')}</TextLink>
      </div>
    </div>
  )
}

/** Sends a signed-in user who still has to finish the first-run guide to /welcome. */
export default function OnboardingRedirect({ children }: { children: ReactNode }) {
  const { user, appUser, userDocError } = useAuth()
  const { pathname } = useLocation()
  if (user && !appUser && userDocError) return <UserDocError />
  if (EXEMPT_PATHS.includes(pathname)) return <>{children}</>
  // Signed in but the user doc is still loading: whether the guide is due is not
  // known yet, so say we're checking instead of flashing the app.
  if (user && !appUser) return <SessionCheck />
  if (onboardingStart(appUser) !== null) return <Navigate to="/welcome" replace />
  return <>{children}</>
}
