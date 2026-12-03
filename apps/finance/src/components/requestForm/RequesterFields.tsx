import { useTranslation } from 'react-i18next'
import { DatePicker, TextField } from 'trust-ui-react'
import type { Committee } from '../../types'
import BankSelect from '../BankSelect'
import CommitteeSelect from '../CommitteeSelect'
import { formatBankAccount, formatPhone } from '../../lib/utils'
import type { FieldError, RequestFormField, RequesterValues } from './requestFormModel'

interface Props {
  values: RequesterValues
  onChange: (patch: Partial<RequesterValues>) => void
  session: string
  errors: FieldError[]
  isVendorRequest: boolean
  isCorporateCard: boolean
}

/** Local-calendar parse/format so the stored 'YYYY-MM-DD' string round-trips unchanged. */
function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null
}

function toIsoDate(date: Date | null): string {
  if (!date) return ''
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${mm}-${dd}`
}

export default function RequesterFields({
  values,
  onChange,
  session,
  errors,
  isVendorRequest,
  isCorporateCard
}: Props) {
  const { t, i18n } = useTranslation()
  const errorFor = (field: RequestFormField) => errors.find((e) => e.field === field)?.message

  const handleBankChange = (bankName: string) => {
    onChange({
      bankName,
      ...(bankName && values.bankAccount
        ? { bankAccount: formatBankAccount(values.bankAccount, bankName) }
        : {})
    })
  }

  return (
    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div data-field="payee">
        <TextField
          label={t('field.payee')}
          required
          autoComplete="name"
          value={values.payee}
          onChange={(e) => onChange({ payee: e.target.value })}
          errorMessage={errorFor('payee')}
          fullWidth
        />
      </div>
      <div data-field="date">
        <DatePicker
          label={t('field.date')}
          required
          value={parseIsoDate(values.date)}
          onChange={(date) => onChange({ date: toIsoDate(date) })}
          dateFormat="yyyy-MM-dd"
          locale={i18n.language}
          mobileVariant="native"
          errorMessage={errorFor('date')}
          className="w-full"
        />
      </div>
      <div data-field="phone">
        <TextField
          label={t('field.phone')}
          required
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={values.phone}
          onChange={(e) => onChange({ phone: formatPhone(e.target.value) })}
          placeholder="010-0000-0000"
          errorMessage={errorFor('phone')}
          fullWidth
        />
      </div>
      <TextField label={t('field.session')} value={session} readOnly disabled fullWidth />
      {!isCorporateCard && (
        <>
          <div data-field="bankName">
            <BankSelect
              value={values.bankName}
              onChange={handleBankChange}
              label={t('field.bank')}
              required
              errorMessage={errorFor('bankName')}
            />
          </div>
          <div data-field="bankAccount">
            <TextField
              label={t('field.bankAccount')}
              required
              inputMode="numeric"
              autoComplete="off"
              value={values.bankAccount}
              onChange={(e) =>
                onChange({ bankAccount: formatBankAccount(e.target.value, values.bankName) })
              }
              placeholder={t('field.bankAccount')}
              errorMessage={errorFor('bankAccount')}
              fullWidth
            />
          </div>
        </>
      )}
      <div className="sm:col-span-2">
        {isVendorRequest ? (
          <TextField
            label={t('field.committee')}
            value={t('committee.preparation')}
            readOnly
            disabled
            fullWidth
          />
        ) : (
          <CommitteeSelect
            value={values.committee}
            onChange={(committee: Committee) => onChange({ committee })}
          />
        )}
      </div>
    </div>
  )
}
