import { useTranslation } from 'react-i18next'
import { Button } from 'trust-ui-react'

interface Props {
  onBack?: () => void
  onSkip?: () => void
  /** 다음 submits the step's form unless this is given (a step without a form). */
  onNext?: () => void
  /** Leave 다음 out (the step has its own primary action). */
  hideNext?: boolean
  nextDisabled?: boolean
  /** Hold 이전 and 나중에 하기, e.g. while an upload the step started is still running. */
  busy?: boolean
  saving?: boolean
}

/** 이전 / 나중에 하기 / 다음 row shared by the optional guide steps. */
export default function StepActions({
  onBack,
  onSkip,
  onNext,
  hideNext,
  nextDisabled,
  busy,
  saving
}: Props) {
  const { t } = useTranslation()
  return (
    <div className="mt-6 flex items-center gap-2 border-t border-finance-border-soft pt-4">
      {onBack && (
        <Button type="button" variant="ghost" onClick={onBack} disabled={saving || busy}>
          {t('onboarding.previous')}
        </Button>
      )}
      <div className="ml-auto flex items-center gap-2">
        {onSkip && (
          <Button type="button" variant="ghost" onClick={onSkip} disabled={saving || busy}>
            {t('onboarding.later')}
          </Button>
        )}
        {!hideNext && (
          <Button
            type={onNext ? 'button' : 'submit'}
            onClick={onNext}
            variant="primary"
            shape="pill"
            loading={saving}
            disabled={nextDisabled}
          >
            {t('common.next')}
          </Button>
        )}
      </div>
    </div>
  )
}
