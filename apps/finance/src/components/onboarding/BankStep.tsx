import { FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TextField, useToast } from 'trust-ui-react'
import { useAuth } from '../../contexts/AuthContext'
import { formatBankAccount } from '../../lib/utils'
import BankSelect from '../BankSelect'
import StepActions from './StepActions'
import StepIntro from './StepIntro'
import type { StepProps } from './types'

/** Step 2: the account refunds and payments go to. Optional. */
export default function BankStep({ onNext, onBack, onSkip }: StepProps) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { appUser, updateAppUser } = useAuth()
  const storedBank = appUser?.bankName || ''
  const storedAccount = appUser?.bankAccount || ''
  const [bankName, setBankName] = useState(storedBank)
  const [bankAccount, setBankAccount] = useState(storedAccount)
  const [saving, setSaving] = useState(false)
  const [incomplete, setIncomplete] = useState(false)

  const handleBankChange = (name: string) => {
    setBankName(name)
    setIncomplete(false)
    if (name && bankAccount) setBankAccount(formatBankAccount(bankAccount, name))
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const name = bankName.trim()
    const account = bankAccount.trim()
    if (!name !== !account) {
      setIncomplete(true)
      return
    }
    if (!name || (name === storedBank && account === storedAccount)) {
      onNext()
      return
    }
    setSaving(true)
    try {
      await updateAppUser({ bankName: name, bankAccount: account })
    } catch (error) {
      console.error('Failed to save bank details:', error)
      toast({ variant: 'danger', message: t('settings.saveFailed') })
      setSaving(false)
      return
    }
    setSaving(false)
    onNext()
  }

  return (
    <form noValidate onSubmit={handleSubmit}>
      <StepIntro>{t('onboarding.bank.why')}</StepIntro>
      <div className="space-y-4">
        <BankSelect value={bankName} onChange={handleBankChange} label={t('field.bank')} />
        <TextField
          label={t('field.bankAccount')}
          inputMode="numeric"
          autoComplete="off"
          value={bankAccount}
          onChange={(e) => {
            setBankAccount(formatBankAccount(e.target.value, bankName))
            setIncomplete(false)
          }}
          placeholder={t('field.bankAccount')}
          error={incomplete}
          errorMessage={incomplete ? t('onboarding.bank.incomplete') : undefined}
          fullWidth
        />
      </div>
      <StepActions onBack={onBack} onSkip={onSkip} saving={saving} />
    </form>
  )
}
