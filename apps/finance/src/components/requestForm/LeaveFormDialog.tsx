import { useTranslation } from 'react-i18next'
import { Button, Dialog } from 'trust-ui-react'
import type { Blocker } from 'react-router-dom'

export default function LeaveFormDialog({
  blocker,
  onLeave
}: {
  blocker: Blocker
  onLeave?: () => void
}) {
  const { t } = useTranslation()
  if (blocker.state !== 'blocked') return null
  const stay = () => blocker.reset?.()

  return (
    <Dialog open onClose={stay} size="sm">
      <Dialog.Title onClose={stay} showClose>
        {t('form.blockerTitle')}
      </Dialog.Title>
      <Dialog.Content>
        <p className="text-sm text-finance-muted">{t('form.blockerMessage')}</p>
      </Dialog.Content>
      <Dialog.Actions>
        <Button variant="outline" onClick={stay}>
          {t('form.continueEditing')}
        </Button>
        <Button
          variant="primary"
          onClick={() => {
            onLeave?.()
            blocker.proceed?.()
          }}
        >
          {t('form.leavePage')}
        </Button>
      </Dialog.Actions>
    </Dialog>
  )
}
