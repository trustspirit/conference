import { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/** Full-screen frame with the navy brand band, for screens shown before the app shell. */
export default function BrandShell({
  title,
  description,
  children,
  footer,
  headerAction
}: {
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  /** Shown opposite the app name, e.g. a sign-out link. */
  headerAction?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div className="finance-app-bg min-h-dvh">
      <header className="finance-masthead px-4 pb-24 pt-10 sm:pb-28 sm:pt-16">
        <div className="mx-auto w-full max-w-md">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-white/70">{t('app.title')}</p>
            {headerAction}
          </div>
          <h1 className="mt-3 text-[1.75rem] font-bold leading-tight tracking-[-0.02em] text-white sm:text-4xl">
            {title}
          </h1>
          {description && (
            <p className="mt-3 text-sm leading-relaxed text-white/75">{description}</p>
          )}
          <span aria-hidden="true" className="mt-6 block h-0.5 w-10 bg-finance-seal" />
        </div>
      </header>
      <main className="mx-auto -mt-16 w-full max-w-md px-4 pb-12 sm:-mt-20">
        {children && <div className="finance-panel rounded-xl p-5 sm:p-6">{children}</div>}
        {footer && <div className="mt-4 px-1">{footer}</div>}
      </main>
    </div>
  )
}
