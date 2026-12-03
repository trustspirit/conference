import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from 'trust-ui-react'
import {
  useOpsBudgetIncludableItems,
  useOpsBudgetAllOperationsItems,
  type AnnotatedOperationsItem
} from '../../hooks/queries/useOpsBudget'
import { OPS_BUDGET_PICKER_PAGE_SIZE } from './listPaging'
import {
  ALL_SESSIONS,
  compareItems,
  filterPickerItems,
  type PickerSortKey,
  type SortDirection
} from './opsBudgetPickerModel'

const PAGE_SIZE = OPS_BUDGET_PICKER_PAGE_SIZE

/** Source list, filters, sort, paging and selection for the ops-budget picker. */
export function useOpsBudgetPickerList(projectId: string) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const includable = useOpsBudgetIncludableItems(projectId)
  const allOps = useOpsBudgetAllOperationsItems(projectId)

  const [search, setSearchValue] = useState('')
  const [sessionFilter, setSessionFilterValue] = useState<string>(ALL_SESSIONS)
  const [showIncluded, setShowIncludedValue] = useState(false)
  const [sortKey, setSortKey] = useState<PickerSortKey>('date')
  const [sortDir, setSortDir] = useState<SortDirection>('desc')
  const [shown, setShown] = useState(PAGE_SIZE)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [selectionClearedToastShown, setSelectionClearedToastShown] = useState(false)

  const rawItems: AnnotatedOperationsItem[] = useMemo(
    () =>
      showIncluded
        ? (allOps.data ?? [])
        : (includable.data ?? []).map((it) => ({ ...it, assignedCategoryId: null })),
    [showIncluded, allOps.data, includable.data]
  )
  const isLoading = showIncluded ? allOps.isLoading : includable.isLoading

  const sessions = useMemo(
    () => Array.from(new Set(rawItems.map((it) => it.snapshot.session))).sort(),
    [rawItems]
  )

  const filtered = useMemo(
    () =>
      filterPickerItems(rawItems, search, sessionFilter).sort((a, b) =>
        compareItems(a, b, sortKey, sortDir)
      ),
    [rawItems, search, sessionFilter, sortKey, sortDir]
  )

  const [pagedLength, setPagedLength] = useState(filtered.length)
  if (pagedLength !== filtered.length) {
    setPagedLength(filtered.length)
    setShown(PAGE_SIZE)
  }

  const clearSelectionForFilterChange = () => {
    setShown(PAGE_SIZE)
    if (selected.size === 0) return
    setSelected(new Set())
    if (!selectionClearedToastShown) {
      toast({ variant: 'info', message: t('dashboard.opsBudget.selectionClearedOnFilterChange') })
      setSelectionClearedToastShown(true)
    }
  }

  const setSearch = (value: string) => {
    if (value === search) return
    setSearchValue(value)
    clearSelectionForFilterChange()
  }

  const setSessionFilter = (value: string) => {
    if (value === sessionFilter) return
    setSessionFilterValue(value)
    clearSelectionForFilterChange()
  }

  const setShowIncluded = (value: boolean) => {
    setShowIncludedValue(value)
    setSelected(new Set())
    setShown(PAGE_SIZE)
  }

  const sortBy = (key: PickerSortKey) => {
    if (key === sortKey) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc')
    } else {
      setSortKey(key)
      setSortDir('desc')
    }
  }

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const filteredCount = filtered.length
  const showMore = useCallback(
    () => setShown((prev) => Math.min(prev + PAGE_SIZE, filteredCount)),
    [filteredCount]
  )

  return {
    rawItems,
    isLoading,
    sessions,
    filtered,
    visibleItems: filtered.slice(0, shown),
    hasMore: shown < filtered.length,
    showMore,
    search,
    setSearch,
    sessionFilter,
    setSessionFilter,
    showIncluded,
    setShowIncluded,
    sortKey,
    sortDir,
    sortBy,
    selected,
    setSelected,
    toggle
  }
}

export type OpsBudgetPickerList = ReturnType<typeof useOpsBudgetPickerList>
