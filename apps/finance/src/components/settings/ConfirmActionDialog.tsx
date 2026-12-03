import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Dialog } from 'trust-ui-react'

export interface ConfirmAction {
  title: string
  message: string
  confirmLabel: string
  tone?: 'primary' | 'danger'
  /** Resolve to close the dialog; reject to keep it open (the caller reports the error). */
  run: () => Promise<unknown>
}

/**
 * Confirmation dialog for an async action. It stays open with a loading confirm
 * button while the action runs and closes only when it succeeds.
 */
export default function ConfirmActionDialog({
  action,
  onClose
}: {
  action: ConfirmAction | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [running, setRunning] = useState(false)

  const close = () => {
    if (!running) onClose()
  }

  const confirm = async () => {
    if (!action) return
    setRunning(true)
    try {
      await action.run()
      onClose()
    } catch {
      // The caller has already surfaced the failure; keep the dialog for a retry.
    } finally {
      setRunning(false)
    }
  }

  return (
    <Dialog open={!!action} onClose={close} size="sm" closeOnBackdrop={!running}>
      <Dialog.Title onClose={close}>{action?.title}</Dialog.Title>
      <Dialog.Content>
        <p className="text-sm text-finance-body">{action?.message}</p>
      </Dialog.Content>
      <Dialog.Actions>
        <Button variant="outline" onClick={close} disabled={running}>
          {t('common.cancel')}
        </Button>
        <Button
          variant={action?.tone === 'danger' ? 'danger' : 'primary'}
          onClick={confirm}
          loading={running}
        >
          {action?.confirmLabel}
        </Button>
      </Dialog.Actions>
    </Dialog>
  )
}
