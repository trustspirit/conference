import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button, Dialog } from 'trust-ui-react'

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
    <Dialog open onClose={() => blocker.reset()} size="sm">
      <Dialog.Title onClose={() => blocker.reset()}>
        {title ?? t('settings.unsavedTitle')}
      </Dialog.Title>
      <Dialog.Content>
        <p className="text-sm text-finance-body">{message ?? t('settings.unsavedMessage')}</p>
      </Dialog.Content>
      <Dialog.Actions>
        <Button variant="outline" onClick={() => blocker.reset()}>
          {t('settings.keepEditing')}
        </Button>
        <Button variant="danger" onClick={() => blocker.proceed()}>
          {t('settings.discardAndLeave')}
        </Button>
      </Dialog.Actions>
    </Dialog>
  )
}
