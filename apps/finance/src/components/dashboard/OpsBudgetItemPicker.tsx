import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Checkbox, Select, TextField } from 'trust-ui-react'
import type { Project } from '../../types'
import EmptyState from '../EmptyState'
import { TableSkeleton } from '../skeletons'
import OpsBudgetPickerModals from './OpsBudgetPickerModals'
import OpsBudgetPickerItemList from './OpsBudgetPickerItemList'
import { ALL_SESSIONS, pickerItemId } from './opsBudgetPickerModel'
import { useOpsBudgetPickerList } from './useOpsBudgetPickerList'
import { useOpsBudgetAddFlow } from './useOpsBudgetAddFlow'

interface Props {
  project: Project
  currentUser: { uid: string; name: string; email: string }
}

/**
 * Picks approved operations items to include in the ops budget. Items are matched to
 * categories by budget code when added; see useOpsBudgetAddFlow for the modal steps.
 * Selection and modal state are per project, so render it with `key={project.id}`.
 */
export default function OpsBudgetItemPicker({ project, currentUser }: Props) {
  const { t } = useTranslation()
  const list = useOpsBudgetPickerList(project.id)
  const flow = useOpsBudgetAddFlow({
    project,
    currentUser,
    onSelectionChange: list.setSelected
  })

  const categoryNameById = useMemo(
    () => new Map(flow.categories.map((c) => [c.id, c.name])),
    [flow.categories]
  )

  const handleAddSelected = () => {
    if (list.selected.size === 0) return
    const targets = list.rawItems.filter(
      (it) => it.assignedCategoryId === null && list.selected.has(pickerItemId(it))
    )
    void flow.addSelected(targets)
  }

  const sessionOptions = [
    { value: ALL_SESSIONS, label: t('dashboard.opsBudget.sessionFilterAll') },
    ...list.sessions.map((s) => ({ value: s, label: s }))
  ]

  return (
    <>
      <OpsBudgetPickerModals flow={flow} />

      <section className="finance-panel rounded-lg p-4 sm:p-6">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-finance-primary">
              {t('dashboard.opsBudget.pickerTitleGlobal')}
            </h3>
            <p className="mt-1 max-w-md text-xs text-finance-muted">
              {t('dashboard.opsBudget.pickerHintGlobal')}
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={handleAddSelected}
            disabled={list.selected.size === 0 || flow.busy}
            className="self-start whitespace-nowrap"
          >
            {t('dashboard.opsBudget.addSelected', { count: list.selected.size })}
          </Button>
        </div>

        <div className="mb-3 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <TextField
            size="sm"
            type="search"
            value={list.search}
            onChange={(e) => list.setSearch(e.target.value)}
            placeholder={t('dashboard.opsBudget.searchPlaceholder')}
            aria-label={t('dashboard.opsBudget.searchPlaceholder')}
            className="min-w-0 sm:min-w-[160px] sm:flex-1"
          />
          <div className="flex items-center justify-between gap-3">
            <Select
              size="sm"
              aria-label={t('dashboard.opsBudget.sessionFilterAll')}
              options={sessionOptions}
              value={list.sessionFilter}
              onChange={(v) => list.setSessionFilter(v as string)}
            />
            <label className="flex cursor-pointer select-none items-center gap-1.5 text-xs text-finance-muted">
              <Checkbox
                checked={list.showIncluded}
                onChange={(e) => list.setShowIncluded(e.target.checked)}
              />
              {t('dashboard.opsBudget.showIncludedItems')}
            </label>
          </div>
        </div>

        {list.isLoading ? (
          <TableSkeleton rows={5} columns={4} />
        ) : list.filtered.length === 0 ? (
          <EmptyState title={t('dashboard.opsBudget.noIncludableItems')} />
        ) : (
          <>
            <p className="mb-2 text-xs text-finance-muted">
              {t('dashboard.opsBudget.itemsShown', {
                shown: list.visibleItems.length,
                total: list.filtered.length
              })}
            </p>
            <OpsBudgetPickerItemList
              list={list}
              categoryNameById={categoryNameById}
              usdToKrwRate={flow.usdToKrwRate}
            />
          </>
        )}
      </section>
    </>
  )
}
