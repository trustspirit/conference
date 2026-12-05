import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import ConfirmDialog from '../ConfirmDialog'

/** Asks before in-app navigation or a tab close would discard unsaved edits. */
export default function UnsavedChangesGuard({
  when,
  title,
  message
}: {
  when: boolean
  title?: string
  message?: string
}) {
  const { t } = useTranslation()
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      when && currentLocation.pathname !== nextLocation.pathname
  )

  useEffect(() => {
    if (!when) return
    const handler = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [when])

  if (blocker.state !== 'blocked') return null
  return (
    <ConfirmDialog
      open
      onClose={() => blocker.reset?.()}
      title={title ?? t('settings.unsavedTitle')}
      confirmLabel={t('settings.discardAndLeave')}
      cancelLabel={t('settings.keepEditing')}
      tone="danger"
      onConfirm={() => blocker.proceed?.()}
    >
      {message ?? t('settings.unsavedMessage')}
    </ConfirmDialog>
  )
}
