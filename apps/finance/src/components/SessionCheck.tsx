import { useTranslation } from 'react-i18next'

/**
 * Shown only while the next screen is unknown (Firebase restoring the session on
 * /login, or the user doc on its way so the first-run guide may still be due).
 * Where the page is known, use its skeleton instead. index.html carries a static
 * copy of the same markup so nothing jumps when React takes over.
 */
export default function SessionCheck({ message }: { message?: string }) {
  const { t } = useTranslation()
  return (
    <div className="finance-app-bg min-h-dvh" role="status" aria-live="polite">
      <div className="finance-masthead fixed inset-x-0 top-0 z-40 flex h-14 items-center px-4 sm:px-6">
        <span className="text-base font-bold text-white">{t('app.title')}</span>
      </div>
      <div className="session-check">
        <svg className="session-check__mark" viewBox="0 0 40 52" aria-hidden="true">
          <path
            className="session-check__paper"
            d="M4 2h32v46l-5.3-3-5.4 3-5.3-3-5.3 3-5.4-3L4 48z"
          />
          <line className="session-check__line" x1="11" y1="14" x2="29" y2="14" />
          <line className="session-check__line" x1="11" y1="22" x2="29" y2="22" />
          <line className="session-check__line" x1="11" y1="30" x2="22" y2="30" />
        </svg>
        <p className="session-check__text">{message ?? t('auth.checkingSession')}</p>
      </div>
    </div>
  )
}
