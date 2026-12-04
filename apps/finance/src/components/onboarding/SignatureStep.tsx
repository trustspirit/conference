import { FormEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from 'trust-ui-react'
import { useAuth } from '../../contexts/AuthContext'
import SignaturePad, { SignaturePadRef } from '../SignaturePad'
import StepActions from './StepActions'
import StepIntro from './StepIntro'
import type { StepProps } from './types'

/** Step 4: the signature shown on requests and approvals. Optional. */
export default function SignatureStep({ onNext, onBack, onSkip }: StepProps) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { appUser, updateAppUser } = useAuth()
  const stored = appUser?.signature || ''
  const [signature, setSignature] = useState(stored)
  const [saving, setSaving] = useState(false)
  const padRef = useRef<SignaturePadRef>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    // Save only a new drawing: no drawing, or a pad cleared and left empty, keeps
    // what is stored. Clearing and redrawing is the pad's own control.
    if (!padRef.current?.hasDrawn() || !signature || signature === stored) {
      onNext()
      return
    }
    setSaving(true)
    try {
      await updateAppUser({ signature })
    } catch (error) {
      console.error('Failed to save signature:', error)
      toast({ variant: 'danger', message: t('settings.saveFailed') })
      setSaving(false)
      return
    }
    setSaving(false)
    onNext()
  }

  return (
    <form noValidate onSubmit={handleSubmit}>
      <StepIntro>{t('onboarding.signature.why')}</StepIntro>
      <p className="mb-2 text-sm font-medium text-finance-text">{t('field.signature')}</p>
      <SignaturePad ref={padRef} initialData={stored} onChange={setSignature} />
      <StepActions onBack={onBack} onSkip={onSkip} saving={saving} />
    </form>
  )
}
