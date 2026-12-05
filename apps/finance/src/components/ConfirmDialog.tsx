import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Dialog } from 'trust-ui-react'

interface Props {
  open: boolean
  onClose: () => void
  title: ReactNode
  /** A string renders as the standard message paragraph. */
  children: ReactNode
  confirmLabel: string
  onConfirm: () => void
  tone?: 'primary' | 'danger'
  cancelLabel?: string
  /** While true the dialog can't be dismissed and the confirm button shows loading. */
  isPending?: boolean
  confirmDisabled?: boolean
  size?: 'sm' | 'md'
}

export default function ConfirmDialog({
  open,
  onClose,
  title,
  children,
  confirmLabel,
  onConfirm,
  tone = 'primary',
  cancelLabel,
  isPending = false,
  confirmDisabled = false,
  size = 'sm'
}: Props) {
  const { t } = useTranslation()
  const close = () => {
    if (!isPending) onClose()
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      size={size}
      closeOnBackdrop={!isPending}
      closeOnEscape={!isPending}
    >
      <Dialog.Title onClose={close}>{title}</Dialog.Title>
      <Dialog.Content>
        {typeof children === 'string' ? (
          <p className="text-sm whitespace-pre-line text-finance-body">{children}</p>
        ) : (
          children
        )}
      </Dialog.Content>
      <Dialog.Actions>
        <Button variant="outline" onClick={close} disabled={isPending}>
          {cancelLabel ?? t('common.cancel')}
        </Button>
        <Button variant={tone} onClick={onConfirm} disabled={confirmDisabled} loading={isPending}>
          {confirmLabel}
        </Button>
      </Dialog.Actions>
    </Dialog>
  )
}
