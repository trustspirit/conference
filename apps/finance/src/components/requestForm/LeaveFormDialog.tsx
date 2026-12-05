import { useTranslation } from 'react-i18next'
import ConfirmDialog from '../ConfirmDialog'
import type { Blocker } from 'react-router-dom'

/** `discards`: the page keeps no draft, so leaving loses what was typed. */
export default function LeaveFormDialog({
  blocker,
  discards = false,
  onLeave
}: {
  blocker: Blocker
  discards?: boolean
  /** Runs before leaving, e.g. to flush a debounced draft save. */
  onLeave?: () => void
}) {
  const { t } = useTranslation()
  if (blocker.state !== 'blocked') return null
  const stay = () => blocker.reset?.()

  return (
    <ConfirmDialog
      open
      onClose={stay}
      title={t(discards ? 'settings.unsavedTitle' : 'form.blockerTitle')}
      confirmLabel={t(discards ? 'settings.discardAndLeave' : 'form.leavePage')}
      cancelLabel={t(discards ? 'settings.keepEditing' : 'form.continueEditing')}
      tone={discards ? 'danger' : 'primary'}
      onConfirm={() => {
        onLeave?.()
        blocker.proceed?.()
      }}
    >
      {t(discards ? 'settings.unsavedMessage' : 'form.blockerMessage')}
    </ConfirmDialog>
  )
}
