import { useState } from 'react'
import ConfirmDialog from '../ConfirmDialog'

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
  const [running, setRunning] = useState(false)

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
    <ConfirmDialog
      open={!!action}
      onClose={onClose}
      title={action?.title}
      confirmLabel={action?.confirmLabel ?? ''}
      tone={action?.tone}
      onConfirm={confirm}
      isPending={running}
    >
      {action?.message ?? ''}
    </ConfirmDialog>
  )
}
