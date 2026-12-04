import { Button, Dialog, TextField } from 'trust-ui-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { krw, usd } from './moneyFormat'
import CategorySwatch from './CategorySwatch'
import { useMediaQuery } from '../../hooks/useMediaQuery'

interface Props {
  budgetCode: number
  itemCount: number
  /** KRW sum of the items (USD items count at the project rate, or 0 without one). */
  itemsTotalKrw: number
  itemsTotalUsd: number
  defaultColor: string
  /** The allocation is the items' sum, so only the name is asked for. */
  onCreate: (name: string) => Promise<void>
  onCancel: () => void
}

export default function OpsBudgetCreateCategoryModal({
  budgetCode,
  itemCount,
  itemsTotalKrw,
  itemsTotalUsd,
  defaultColor,
  onCreate,
  onCancel
}: Props) {
  const { t } = useTranslation()
  const coarse = useMediaQuery('(pointer: coarse)')
  const [name, setName] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const canSubmit = name.trim().length > 0

  const handleConfirm = async () => {
    if (isSubmitting || !canSubmit) return
    setIsSubmitting(true)
    try {
      await onCreate(name.trim())
    } finally {
      setIsSubmitting(false)
    }
  }

  const close = () => {
    if (!isSubmitting) onCancel()
  }

  return (
    <Dialog open onClose={close} size="sm" closeOnBackdrop={false}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void handleConfirm()
        }}
      >
        <Dialog.Title onClose={close}>{t('dashboard.opsBudget.createCategoryTitle')}</Dialog.Title>
        <Dialog.Content>
          <p className="mb-4 text-sm text-finance-body">
            {t('dashboard.opsBudget.createCategoryHelp', { code: budgetCode, count: itemCount })}
          </p>
          <div className="space-y-3">
            <TextField
              size="sm"
              fullWidth
              autoFocus={!coarse}
              label={t('dashboard.opsBudget.colName')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('dashboard.opsBudget.namePlaceholder')}
            />
            <div>
              <p className="mb-1 text-xs text-finance-muted">
                {t('dashboard.opsBudget.colBudgetCode')}
              </p>
              <p className="flex items-center gap-2 text-sm">
                <CategorySwatch color={defaultColor} />
                <span className="font-mono">{budgetCode}</span> — {t(`budgetCode.${budgetCode}`)}
              </p>
            </div>
            <div className="rounded border border-finance-border-soft bg-finance-surface px-3 py-2">
              <p className="text-xs text-finance-muted">
                {t('dashboard.opsBudget.autoAllocation')}
              </p>
              <p className="font-mono text-sm font-semibold">
                {krw(itemsTotalKrw)}
                {itemsTotalUsd > 0 && (
                  <span className="ml-2 text-xs font-normal text-finance-muted">
                    + {usd(itemsTotalUsd)}
                  </span>
                )}
              </p>
              <p className="mt-0.5 text-xs text-finance-muted">
                {t('dashboard.opsBudget.autoAllocationHint', { count: itemCount })}
              </p>
            </div>
          </div>
        </Dialog.Content>
        <Dialog.Actions>
          <Button type="button" variant="ghost" onClick={close} disabled={isSubmitting}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={!canSubmit} loading={isSubmitting}>
            {t('common.next')}
          </Button>
        </Dialog.Actions>
      </form>
    </Dialog>
  )
}
