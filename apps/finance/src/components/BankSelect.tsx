import { useTranslation } from 'react-i18next'
import { Select } from 'trust-ui-react'
import { BANKS } from '../constants/banks'

interface Props {
  value: string
  onChange: (bankName: string) => void
  label?: string
  required?: boolean
  errorMessage?: string
}

export default function BankSelect({ value, onChange, label, required, errorMessage }: Props) {
  const { t } = useTranslation()
  const isKnownBank = !value || BANKS.some((b) => b.name === value)

  const options = [
    { value: '', label: t('field.bankSelect') },
    ...(!isKnownBank ? [{ value, label: t('field.bankCustomValue', { name: value }) }] : []),
    ...BANKS.map((bank) => ({ value: bank.name, label: bank.name }))
  ]

  return (
    <Select
      options={options}
      value={value}
      onChange={(v) => onChange(v as string)}
      placeholder={t('field.bankSelect')}
      label={label}
      required={required}
      errorMessage={errorMessage}
      fullWidth
      searchable
    />
  )
}
