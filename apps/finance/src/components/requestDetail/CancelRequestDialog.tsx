import { useTranslation } from 'react-i18next'
import ConfirmDialog from '../ConfirmDialog'

export default function CancelRequestDialog({
  open,
  onClose,
  onConfirm,
  isPending
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  isPending: boolean
}) {
  const { t } = useTranslation()
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title={t('approval.cancelRequest')}
      confirmLabel={t('approval.cancelRequest')}
      cancelLabel={t('common.goBack')}
      tone="danger"
      onConfirm={onConfirm}
      isPending={isPending}
    >
      {t('approval.cancelConfirm')}
    </ConfirmDialog>
  )
}
