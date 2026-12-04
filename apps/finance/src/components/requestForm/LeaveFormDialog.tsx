import { useTranslation } from 'react-i18next'
import { Button, Dialog } from 'trust-ui-react'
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
    <Dialog open onClose={stay} size="sm">
      <Dialog.Title onClose={stay} showClose>
        {t(discards ? 'settings.unsavedTitle' : 'form.blockerTitle')}
      </Dialog.Title>
      <Dialog.Content>
        <p className="text-sm text-finance-muted">
          {t(discards ? 'settings.unsavedMessage' : 'form.blockerMessage')}
        </p>
      </Dialog.Content>
      <Dialog.Actions>
        <Button variant="outline" onClick={stay}>
          {t(discards ? 'settings.keepEditing' : 'form.continueEditing')}
        </Button>
        <Button
          variant={discards ? 'danger' : 'primary'}
          onClick={() => {
            onLeave?.()
            blocker.proceed?.()
          }}
        >
          {t(discards ? 'settings.discardAndLeave' : 'form.leavePage')}
        </Button>
      </Dialog.Actions>
    </Dialog>
  )
}
