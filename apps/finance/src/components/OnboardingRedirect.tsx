import { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { onboardingStart } from '../lib/onboarding'
import SessionCheck from './SessionCheck'

/** Paths a user may open while the first-run guide is still due. */
const EXEMPT_PATHS = ['/login', '/profile', '/welcome']

/** Sends a signed-in user who still has to finish the first-run guide to /welcome. */
export default function OnboardingRedirect({ children }: { children: ReactNode }) {
  const { user, appUser } = useAuth()
  const { pathname } = useLocation()
  if (EXEMPT_PATHS.includes(pathname)) return <>{children}</>
  // Signed in but the user doc is still loading: whether the guide is due is not
  // known yet, so say we're checking instead of flashing the app.
  if (user && !appUser) return <SessionCheck />
  if (onboardingStart(appUser) !== null) return <Navigate to="/welcome" replace />
  return <>{children}</>
}
