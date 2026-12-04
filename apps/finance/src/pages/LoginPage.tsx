import { useState, useEffect, useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../contexts/AuthContext'
import { Navigate } from 'react-router-dom'
import BrandShell from '../components/BrandShell'
import { PageSkeleton } from '../components/skeletons'
import { roleNameValues } from '../lib/roleNames'

const LOGIN_TIMEOUT_MS = 30_000

/** Google's standard multicolour "G" from the Sign in with Google branding kit. */
function GoogleMark() {
  return (
    <svg className="gsi-button__logo" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}

export default function LoginPage() {
  const { t } = useTranslation()
  const { user, loading, signInWithGoogle } = useAuth()
  const [signingIn, setSigningIn] = useState(false)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearLoginTimeout = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }, [])

  useEffect(() => () => clearLoginTimeout(), [clearLoginTimeout])

  const handleSignIn = async () => {
    setSigningIn(true)
    clearLoginTimeout()
    timeoutRef.current = setTimeout(() => {
      setSigningIn(false)
    }, LOGIN_TIMEOUT_MS)
    try {
      await signInWithGoogle()
    } catch {
      setSigningIn(false)
      clearLoginTimeout()
    }
  }

  if (user) return <Navigate to="/my-requests" replace />
  // Until Firebase restores the session we can't tell a returning user from a
  // new one; most visits are returning users, so show the app shell rather than
  // flashing the login screen before the redirect.
  if (loading) return <PageSkeleton />
  const busy = loading || signingIn

  return (
    <BrandShell title={t('auth.loginTitle')} description={t('auth.loginSubtitle')}>
      {/* Google's Sign in with Google button (light theme, pill), not a brand-styled button:
          Google's branding guidelines fix its colours, font, logo and proportions. */}
      <button
        type="button"
        className="gsi-button"
        onClick={handleSignIn}
        disabled={busy}
        aria-busy={busy}
      >
        <GoogleMark />
        <span className="gsi-button__label">
          {loading ? t('auth.loading') : signingIn ? t('auth.signingIn') : t('auth.googleLogin')}
        </span>
      </button>
      <p className="mt-4 text-xs leading-relaxed text-finance-muted">
        {t('auth.loginNote', roleNameValues(t))}
      </p>
    </BrandShell>
  )
}
