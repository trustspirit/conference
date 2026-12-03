import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../contexts/AuthContext'
import { Committee } from '../types'
import { formatPhone } from '../lib/utils'
import { Dialog, TextField, Button, Checkbox, useToast } from 'trust-ui-react'
import ErrorAlert from './ErrorAlert'
import CommitteeSelect from './CommitteeSelect'

export default function DisplayNameModal() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { appUser, updateAppUser, setNeedsDisplayName } = useAuth()
  const [displayName, setDisplayName] = useState(appUser?.name || '')
  const [phone, setPhone] = useState(appUser?.phone || '')
  const [committee, setCommittee] = useState<Committee | ''>('')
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
      setNeedsDisplayName(false)
    } catch (error) {
      console.error('Failed to save profile:', error)
      toast({ variant: 'danger', message: t('settings.saveFailed') })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onClose={() => {}} size="md">
      <Dialog.Title showClose={false}>{t('setup.title')}</Dialog.Title>
      <Dialog.Content>
        <p className="mb-4 text-sm text-finance-muted">{t('setup.description')}</p>

        <ErrorAlert errors={errors} />

        <form id="profile-setup-form" noValidate onSubmit={handleSave} className="space-y-3">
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
            name="init-committee"
            label={t('field.defaultCommittee')}
          />

          <div className="space-y-2 rounded-lg border border-finance-border bg-finance-surface p-3">
            <p className="max-h-40 overflow-y-auto text-sm leading-relaxed text-finance-body">
              {t('consent.agreement')}
            </p>
            <Checkbox
              checked={consentAgreed}
              onChange={(e) => edit(setConsentAgreed)(e.target.checked)}
              label={t('consent.checkboxLabel')}
            />
          </div>
        </form>
      </Dialog.Content>
      <Dialog.Actions>
        <Button
          type="submit"
          form="profile-setup-form"
          variant="primary"
          loading={saving}
          fullWidth
        >
          {t('setup.start')}
        </Button>
      </Dialog.Actions>
    </Dialog>
  )
}
