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
import { effectiveKrwForSnapshot } from './opsBudgetSelectors'
import { krw } from './moneyFormat'
import DecisionBar, { DecisionBarSpacer } from '../DecisionBar'

interface Props {
  project: Project
  currentUser: { uid: string; name: string; email: string }
  readOnly: boolean
}

/**
 * Picks approved operations items to include in the ops budget. Items are matched to
 * categories by budget code when added; see useOpsBudgetAddFlow for the modal steps.
 * Selection and modal state are per project, so render it with `key={project.id}`.
 */
export default function OpsBudgetItemPicker({ project, currentUser, readOnly }: Props) {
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

  const targets = useMemo(
    () =>
      list.rawItems.filter(
        (it) => it.assignedCategoryId === null && list.selected.has(pickerItemId(it))
      ),
    [list.rawItems, list.selected]
  )
  const targetsKrw = targets.reduce(
    (sum, it) => sum + effectiveKrwForSnapshot(it.snapshot, flow.usdToKrwRate),
    0
  )

  const sessionOptions = [
    { value: ALL_SESSIONS, label: t('dashboard.opsBudget.sessionFilterAll') },
    ...list.sessions.map((s) => ({ value: s, label: s }))
  ]

  return (
    <>
      <OpsBudgetPickerModals flow={flow} />

      {!readOnly && (
        // The picker sits at the end of a long tab: on phones the fixed bar shows only once
        // something is selected, not over the charts above.
        <DecisionBar
          hideOnPhone={targets.length === 0}
          leading={
            targets.length > 0 && (
              <span aria-live="polite" className="tabular-nums">
                {t('dashboard.opsBudget.selectedSummary', {
                  count: targets.length,
                  amount: krw(targetsKrw)
                })}
              </span>
            )
          }
        >
          <Button
            variant="primary"
            shape="pill"
            onClick={() => void flow.addSelected(targets)}
            disabled={targets.length === 0 || flow.busy}
            className="whitespace-nowrap"
          >
            {t('dashboard.opsBudget.addSelected', { count: targets.length })}
          </Button>
        </DecisionBar>
      )}

      <section className="finance-panel rounded-lg p-4 sm:p-6">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-finance-primary">
            {t('dashboard.opsBudget.pickerTitleGlobal')}
          </h3>
          <p className="mt-1 max-w-md text-xs text-finance-muted">
            {t('dashboard.opsBudget.pickerHintGlobal')}
          </p>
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
      {!readOnly && targets.length > 0 && <DecisionBarSpacer />}
    </>
  )
}
