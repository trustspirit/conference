import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Checkbox, Dialog } from 'trust-ui-react'
import type { AnnotatedOperationsItem } from '../../hooks/queries/useOpsBudget'
import type { OpsBudgetCategory } from '../../types'
import CategorySwatch from './CategorySwatch'
import { categoryColor } from './opsBudgetSelectors'
import { submitterLabel } from './opsBudgetPickerModel'

interface Props {
  item: AnnotatedOperationsItem
  matchingCategories: OpsBudgetCategory[]
  onChoose: (categoryId: string, applyToAll: boolean) => void
  onSkip: () => void
}

export default function OpsBudgetDisambiguateModal({
  item,
  matchingCategories,
  onChoose,
  onSkip
}: Props) {
  const { t } = useTranslation()
  const [applyToAll, setApplyToAll] = useState(false)

  return (
    <Dialog open onClose={onSkip} size="sm">
      <Dialog.Title onClose={onSkip}>{t('dashboard.opsBudget.disambiguateTitle')}</Dialog.Title>
      <Dialog.Content>
        <p className="mb-3 text-sm text-finance-body">
          {t('dashboard.opsBudget.disambiguateHelp', { code: item.snapshot.budgetCode })}
        </p>
        <p className="mb-3 text-sm">
          <span className="font-medium">{submitterLabel(item)}</span>
          {' · '}
          <span className="text-finance-muted">{item.snapshot.description}</span>
        </p>
        <label className="mb-3 flex cursor-pointer items-center gap-2 text-xs text-finance-muted">
          <Checkbox checked={applyToAll} onChange={(e) => setApplyToAll(e.target.checked)} />
          {t('dashboard.opsBudget.applyToAllMatching')}
        </label>
        <ul className="divide-y divide-finance-border-soft rounded border border-finance-border">
          {matchingCategories.map((cat) => (
            <li key={cat.id}>
              <button
                type="button"
                onClick={() => onChoose(cat.id, applyToAll)}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-finance-primary-subtle focus-visible:bg-finance-primary-subtle"
              >
                <CategorySwatch color={categoryColor(cat)} />
                <span className="font-medium">{cat.name}</span>
                <span className="ml-auto font-mono text-xs text-finance-muted">
                  {cat.budgetCode}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Dialog.Content>
      <Dialog.Actions>
        <Button type="button" variant="ghost" onClick={onSkip}>
          {t('dashboard.opsBudget.skipItem')}
        </Button>
      </Dialog.Actions>
    </Dialog>
  )
}
