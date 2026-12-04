import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Checkbox, TextField, useToast } from 'trust-ui-react'
import { useAuth } from '../../contexts/AuthContext'
import { Committee } from '../../types'
import { formatPhone } from '../../lib/utils'
import ErrorAlert from '../ErrorAlert'
import CommitteeSelect from '../CommitteeSelect'
import type { StepProps } from './types'

/** Step 1: the name, phone, committee and privacy consent every account needs. */
export default function BasicsStep({ onNext }: StepProps) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { appUser, updateAppUser, logout } = useAuth()
  const [displayName, setDisplayName] = useState(appUser?.displayName || appUser?.name || '')
  const [phone, setPhone] = useState(appUser?.phone || '')
  // A new account is created with a placeholder committee; make the user choose.
  const [committee, setCommittee] = useState<Committee | ''>(
    appUser?.displayName ? (appUser.defaultCommittee ?? '') : ''
  )
  const [consentAgreed, setConsentAgreed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<string[]>([])

  const validate = (): string[] => {
    const errs: string[] = []
    if (!displayName.trim()) errs.push(t('validation.displayNameRequired'))
    if (!phone.trim()) errs.push(t('validation.phoneRequired'))
    if (!committee) errs.push(t('validation.committeeRequired'))
    if (!consentAgreed) errs.push(t('validation.consentRequired'))
    return errs
  }

  const edit =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value)
      if (errors.length > 0) setErrors([])
    }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const validationErrors = validate()
    if (validationErrors.length > 0) {
      setErrors(validationErrors)
      return
    }
    setErrors([])
    setSaving(true)
    try {
      await updateAppUser({
        displayName: displayName.trim(),
        phone: phone.trim(),
        defaultCommittee: committee as Committee,
        consentAgreedAt: new Date().toISOString()
      })
    } catch (error) {
      console.error('Failed to save profile:', error)
      toast({ variant: 'danger', message: t('settings.saveFailed') })
      setSaving(false)
      return
    }
    setSaving(false)
    onNext()
  }

  return (
    <form noValidate onSubmit={handleSave}>
      <p className="mb-5 text-sm leading-relaxed text-finance-muted">
        {t('onboarding.basics.intro')}
      </p>

      <ErrorAlert errors={errors} />

      <div className="space-y-4">
        <TextField
          label={t('field.displayName')}
          required
          helperText={t('settings.displayNameHint')}
          value={displayName}
          onChange={(e) => edit(setDisplayName)(e.target.value)}
          autoComplete="name"
          fullWidth
        />

        <TextField
          label={t('field.phone')}
          required
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => edit(setPhone)(formatPhone(e.target.value))}
          placeholder="010-0000-0000"
          fullWidth
        />

        <CommitteeSelect
          value={committee}
          onChange={edit(setCommittee)}
          name="onboarding-committee"
          label={t('field.defaultCommittee')}
        />

        <section className="border-t border-finance-border-soft pt-4">
          <h2 className="text-sm font-semibold text-finance-text">{t('consent.title')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-finance-body">{t('consent.agreement')}</p>
          <div className="mt-3">
            <Checkbox
              checked={consentAgreed}
              onChange={(e) => edit(setConsentAgreed)(e.target.checked)}
              label={t('consent.checkboxLabel')}
            />
          </div>
        </section>
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        <Button type="button" variant="ghost" onClick={logout} disabled={saving}>
          {t('onboarding.basics.decline')}
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          {t('common.next')}
        </Button>
      </div>
    </form>
  )
}
