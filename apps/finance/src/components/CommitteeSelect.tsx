import { Radio, RadioGroup } from 'trust-ui-react'
import { useTranslation } from 'react-i18next'
import { Committee } from '../types'

interface Props {
  value: Committee | ''
  onChange: (value: Committee) => void
  name?: string
  label?: string
}

export default function CommitteeSelect({ value, onChange, name = 'committee', label }: Props) {
  const { t } = useTranslation()
  const groupLabel = label ?? t('committee.label')
  return (
    <div>
      <p className="mb-1 text-sm font-medium text-finance-text-secondary" aria-hidden="true">
        {groupLabel} <span className="text-finance-danger">*</span>
      </p>
      <RadioGroup
        name={name}
        label={groupLabel}
        value={value}
        onChange={(v) => onChange(v as Committee)}
        direction="horizontal"
      >
        <Radio value="operations" label={t('committee.operations')} />
        <Radio value="preparation" label={t('committee.preparation')} />
      </RadioGroup>
    </div>
  )
}
