import { FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import BankBookSection from '../settings/BankBookSection'
import StepActions from './StepActions'
import StepIntro from './StepIntro'
import type { StepProps } from './types'

/**
 * Step 3: the bankbook copy. Optional. BankBookSection uploads and saves the user
 * doc itself, so 다음 only has to wait until no picked file is left unsent.
 */
export default function BankBookStep({ onNext, onBack, onSkip }: StepProps) {
  const { t } = useTranslation()
  const [pending, setPending] = useState(false)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!pending) onNext()
  }

  return (
    <form noValidate onSubmit={handleSubmit}>
      <StepIntro>{t('onboarding.bankbook.why')}</StepIntro>
      <BankBookSection onPendingChange={setPending} />
      {pending && (
        <p className="mt-3 text-xs text-finance-muted">{t('onboarding.bankbook.uploadFirst')}</p>
      )}
      <StepActions onBack={onBack} onSkip={onSkip} nextDisabled={pending} busy={pending} />
    </form>
  )
}
