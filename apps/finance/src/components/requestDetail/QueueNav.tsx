import { useTranslation } from 'react-i18next'
import { Button } from 'trust-ui-react'
import TextLink from '../TextLink'

interface Props {
  backPath: string
  remainingCount: number
  nextId: string | null
  onNext: (nextId: string) => void
}

export default function QueueNav({ backPath, remainingCount, nextId, onNext }: Props) {
  const { t } = useTranslation()
  return (
    <div className="mb-4 flex min-h-8 items-center justify-between gap-3">
      <TextLink to={backPath} back>
        {t('common.backToList')}
      </TextLink>
      {nextId && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-finance-muted">
            {t('approval.remainingCount', { count: remainingCount })}
          </span>
          <Button variant="outline" size="sm" shape="pill" onClick={() => onNext(nextId)}>
            {t('detail.nextRequest')}
          </Button>
        </div>
      )}
    </div>
  )
}
