import { FormEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { Button, SegmentedControl, TextField, useToast } from 'trust-ui-react'
import { queryKeys } from '../../hooks/queries/queryKeys'
import { formatPhone, formatBankAccount } from '../../lib/utils'
import BankSelect from '../BankSelect'
import { useAuth } from '../../contexts/AuthContext'
import { AppUser, Committee } from '../../types'
import SignaturePad, { SignaturePadRef } from '../SignaturePad'
import CommitteeSelect from '../CommitteeSelect'
import BankBookSection from './BankBookSection'
import UnsavedChangesGuard from './UnsavedChangesGuard'

type Language = 'ko' | 'en'

function LanguageSwitch() {
  const { t, i18n } = useTranslation()
  const language: Language = i18n.language.startsWith('en') ? 'en' : 'ko'
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-medium text-finance-text">{t('settings.language')}</span>
      <SegmentedControl<Language>
        aria-label={t('settings.language')}
        value={language}
        onChange={(lng) => i18n.changeLanguage(lng)}
        options={[
          { value: 'ko', label: '한국어' },
          { value: 'en', label: 'English' }
        ]}
      />
    </div>
  )
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="border-b border-finance-border-soft pb-2 text-sm font-semibold text-finance-text">
      {children}
    </h3>
  )
}

export default function PersonalSettings({ appUser }: { appUser: AppUser }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { updateAppUser } = useAuth()
  const queryClient = useQueryClient()
  const [displayName, setDisplayName] = useState(appUser.displayName || '')
  const [displayNameError, setDisplayNameError] = useState<string | null>(null)
  const [phone, setPhone] = useState(appUser.phone || '')
  const [bankName, setBankName] = useState(appUser.bankName || '')
  const [bankAccount, setBankAccount] = useState(appUser.bankAccount || '')
  const [defaultCommittee, setDefaultCommittee] = useState<Committee>(
    appUser.defaultCommittee || 'operations'
  )
  const [signature, setSignature] = useState(appUser.signature || '')
  const [signatureCleared, setSignatureCleared] = useState(false)
  // Bumped after a save so the pad remounts showing the saved signature, locked.
  const [signaturePadKey, setSignaturePadKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const [bankBookPending, setBankBookPending] = useState(false)
  const signaturePadRef = useRef<SignaturePadRef>(null)

  const profileDirty =
    displayName !== (appUser.displayName || '') ||
    phone !== (appUser.phone || '') ||
    bankName !== (appUser.bankName || '') ||
    bankAccount !== (appUser.bankAccount || '') ||
    defaultCommittee !== (appUser.defaultCommittee || 'operations') ||
    signature !== (appUser.signature || '')

  const handleBankChange = (name: string) => {
    setBankName(name)
    if (name && bankAccount) setBankAccount(formatBankAccount(bankAccount, name))
  }

  const handleResetSignature = () => {
    signaturePadRef.current?.clear()
    setSignature('')
    setSignatureCleared(true)
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (!displayName.trim()) {
      setDisplayNameError(t('validation.displayNameRequired'))
      return
    }
    // Keep the stored signature unless the user drew a new one or explicitly cleared it.
    const effectiveSignature = signatureCleared
      ? ''
      : signaturePadRef.current?.hasDrawn()
        ? signature
        : appUser.signature || ''
    setSaving(true)
    try {
      await updateAppUser({
        displayName: displayName.trim(),
        phone: phone.trim(),
        bankName: bankName.trim(),
        bankAccount: bankAccount.trim(),
        defaultCommittee,
        signature: effectiveSignature
      })
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all() })
      setDisplayName((v) => v.trim())
      setPhone((v) => v.trim())
      setBankAccount((v) => v.trim())
      setSignatureCleared(false)
      // Saved: show what was stored (the old signature survives "다시 서명" without
      // drawing) read-only until the user picks "다시 서명" again.
      setSignature(effectiveSignature)
      setSignaturePadKey((k) => k + 1)
      toast({ variant: 'success', message: t('common.saved') })
    } catch {
      toast({ variant: 'danger', message: t('settings.saveFailed') })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSave} noValidate className="space-y-6">
      <UnsavedChangesGuard when={(profileDirty || bankBookPending) && !saving} />

      <LanguageSwitch />

      <section className="space-y-4">
        <SectionTitle>{t('settings.profileSection')}</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('field.googleName')}
            value={appUser.name || ''}
            readOnly
            variant="filled"
            fullWidth
          />
          <TextField
            label={t('field.email')}
            value={appUser.email || ''}
            readOnly
            variant="filled"
            fullWidth
          />
        </div>
        <TextField
          label={t('field.displayName')}
          required
          autoComplete="name"
          value={displayName}
          onChange={(e) => {
            setDisplayName(e.target.value)
            setDisplayNameError(null)
          }}
          error={!!displayNameError}
          errorMessage={displayNameError ?? undefined}
          helperText={t('settings.displayNameHint')}
          fullWidth
        />
        <TextField
          label={t('field.phone')}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(formatPhone(e.target.value))}
          placeholder="010-0000-0000"
          fullWidth
        />
        <div>
          <CommitteeSelect
            value={defaultCommittee}
            onChange={setDefaultCommittee}
            name="default-committee"
            label={t('field.defaultCommittee')}
          />
          <p className="mt-1 text-xs text-finance-muted">{t('settings.committeeHint')}</p>
        </div>
      </section>

      <section className="space-y-4">
        <SectionTitle>{t('settings.paymentSection')}</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <BankSelect value={bankName} onChange={handleBankChange} label={t('field.bank')} />
          <TextField
            label={t('field.bankAccount')}
            inputMode="numeric"
            autoComplete="off"
            value={bankAccount}
            onChange={(e) => setBankAccount(formatBankAccount(e.target.value, bankName))}
            placeholder={t('field.bankAccount')}
            fullWidth
          />
        </div>
        <BankBookSection onPendingChange={setBankBookPending} />
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between border-b border-finance-border-soft pb-2">
          <h3 className="text-sm font-semibold text-finance-text">{t('field.signature')}</h3>
          {signature && (
            <Button type="button" variant="ghost" size="sm" onClick={handleResetSignature}>
              {t('common.clear')}
            </Button>
          )}
        </div>
        <SignaturePad
          key={signaturePadKey}
          ref={signaturePadRef}
          initialData={signature}
          onChange={(dataUrl) => {
            setSignature(dataUrl)
            if (dataUrl) setSignatureCleared(false)
          }}
        />
        <p className="text-xs text-finance-muted">{t('settings.signatureHint')}</p>
      </section>

      <div className="flex items-center justify-end gap-3 border-t border-finance-border-soft pt-4">
        {profileDirty && (
          <span className="text-xs text-finance-warning">{t('settings.unsavedBadge')}</span>
        )}
        <Button
          type="submit"
          variant="primary"
          shape="pill"
          disabled={!profileDirty}
          loading={saving}
        >
          {t('common.save')}
        </Button>
      </div>
    </form>
  )
}
