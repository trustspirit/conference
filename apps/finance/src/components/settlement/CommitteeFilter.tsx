import { SegmentedControl } from 'trust-ui-react'
import { useTranslation } from 'react-i18next'
import type { Committee } from '../../types'

export type CommitteeFilterValue = 'all' | Committee

interface Props {
  value: CommitteeFilterValue
  onChange: (next: CommitteeFilterValue) => void
  className?: string
}

export default function CommitteeFilter({ value, onChange, className }: Props) {
  const { t } = useTranslation()
  return (
    <SegmentedControl<CommitteeFilterValue>
      value={value}
      onChange={onChange}
      aria-label={t('field.committee')}
      className={className}
      options={[
        { value: 'all', label: t('status.all') },
        { value: 'operations', label: t('committee.operationsShort') },
        { value: 'preparation', label: t('committee.preparationShort') }
      ]}
    />
  )
}
