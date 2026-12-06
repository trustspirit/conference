import { useTranslation } from 'react-i18next'
import OpsBudgetRedistributeModal from './OpsBudgetRedistributeModal'
import OpsBudgetCreateCategoryModal from './OpsBudgetCreateCategoryModal'
import OpsBudgetDisambiguateModal from './OpsBudgetDisambiguateModal'
import {
  computeRedistributeContext,
  effectiveKrwForSnapshot,
  paletteColor
} from './opsBudgetSelectors'
import type { OpsBudgetAddFlow } from './useOpsBudgetAddFlow'

/** Renders whichever step of the add pipeline is active (at most one). */
export default function OpsBudgetPickerModals({ flow }: { flow: OpsBudgetAddFlow }) {
  const { t } = useTranslation()
  const { categories, usdToKrwRate, includedWithResolved } = flow

  const overflow = flow.overflow.current
  if (overflow) {
    return (
      <OpsBudgetRedistributeModal
        key={overflow.categoryId}
        pool={overflow.pool}
        deficit={overflow.overflow}
        sourceLabel={overflow.sourceLabel}
        totalKrw={null}
        applying={flow.savingCategories}
        onApply={(deductions) => flow.overflow.apply(overflow.categoryId, deductions)}
        onCancel={() => flow.overflow.skip(overflow.categoryId)}
      />
    )
  }

  const ambiguousItem = flow.disambiguation.current
  if (ambiguousItem) {
    return (
      <OpsBudgetDisambiguateModal
        key={`${ambiguousItem.requestId}__${ambiguousItem.itemIndex}`}
        item={ambiguousItem}
        matchingCategories={categories.filter(
          (c) => c.budgetCode === ambiguousItem.snapshot.budgetCode
        )}
        onChoose={flow.disambiguation.choose}
        onSkip={flow.disambiguation.skip}
      />
    )
  }

  const pendingCategory = flow.newCategoryRedistribution.pending
  if (pendingCategory) {
    const draft = pendingCategory.category
    const ctx = computeRedistributeContext(
      categories,
      draft,
      pendingCategory.effectiveTotalKrw,
      includedWithResolved
    )
    return (
      <OpsBudgetRedistributeModal
        pool={ctx.availablePool}
        deficit={ctx.deficit}
        sourceLabel={t('dashboard.opsBudget.createNewSource', {
          name: draft.name,
          amount: draft.allocatedKrw.toLocaleString('en-US')
        })}
        totalKrw={pendingCategory.effectiveTotalKrw}
        newSumBeforeRedistribute={ctx.newSum}
        applying={flow.savingCategories}
        onApply={flow.newCategoryRedistribution.apply}
        onCancel={flow.newCategoryRedistribution.cancel}
      />
    )
  }

  const code = flow.createCategoryFlow.currentCode
  if (code !== null) {
    const itemsForCode = flow.createCategoryFlow.itemsFor(code)
    const itemsTotalKrw = itemsForCode.reduce(
      (s, it) => s + effectiveKrwForSnapshot(it.snapshot, usdToKrwRate),
      0
    )
    const itemsTotalUsd = itemsForCode.reduce(
      (s, it) => s + (it.snapshot.currency === 'USD' ? it.snapshot.amountUsd : 0),
      0
    )
    return (
      <OpsBudgetCreateCategoryModal
        key={code}
        budgetCode={code}
        itemCount={itemsForCode.length}
        itemsTotalKrw={itemsTotalKrw}
        itemsTotalUsd={itemsTotalUsd}
        defaultColor={paletteColor(categories.length)}
        onCreate={(name) => flow.createCategoryFlow.create(name, itemsTotalKrw, code, itemsForCode)}
        onCancel={() => flow.createCategoryFlow.skip(code)}
      />
    )
  }

  return null
}
