import { useTranslation } from 'react-i18next'
import { Button } from 'trust-ui-react'
import TextLink from '../TextLink'
import type { DecisionStage } from '../../lib/decisionQueue'

interface Props {
  backPath: string
  stage: DecisionStage | null
  remainingCount: number
  nextId: string | null
  /** The viewer can still decide this one, so moving on skips it. */
  undecided: boolean
  onNext: (nextId: string) => void
}

export default function QueueNav({
  backPath,
  stage,
  remainingCount,
  nextId,
  undecided,
  onNext
}: Props) {
  const { t } = useTranslation()
  return (
    <div className="mb-4 flex min-h-8 items-center justify-between gap-3">
      <TextLink to={backPath} back>
        {t('common.backToList')}
      </TextLink>
      {stage && nextId && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-finance-muted">
            {t(`approval.remaining.${stage}`, { count: remainingCount })}
          </span>
          <Button variant="outline" size="sm" shape="pill" onClick={() => onNext(nextId)}>
            {undecided ? t('detail.skipRequest') : t('detail.nextRequest')}
          </Button>
        </div>
      )}
    </div>
  )
}
