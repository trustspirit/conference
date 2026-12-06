import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from 'trust-ui-react'
import {
  useUpdateOpsBudgetCategories,
  useDeleteCategoryWithInclusions
} from '../../hooks/queries/useOpsBudget'
import { UNIQUE_BUDGET_CODES } from '../../constants/budgetCodes'
import type { OpsBudgetCategory, OpsBudgetInclusion, Project } from '../../types'
import type { ConfirmAction } from '../settings/ConfirmActionDialog'
import {
  paletteColor,
  computeCategoryTotals,
  checkRedistribution,
  checkTotalReduction,
  effectiveTotalKrw,
  newCategoryId,
  resolveUsdToKrwRate,
  sortCategories,
  type RedistributePoolEntry,
  type RedistributionCheck
} from './opsBudgetSelectors'
import { includedKrwByCategory } from './opsBudgetPickerModel'

export interface CategoryDraft {
  name: string
  budgetCode: number
  allocatedKrw: number
}

type RedistributePool = RedistributePoolEntry[]

type RedistributeState =
  | {
      mode: 'add' | 'edit'
      pool: RedistributePool
      deficit: number
      sourceLabel: string
      newSumBefore: number
      totalKrw: number
      draftCategory: OpsBudgetCategory
    }
  | {
      mode: 'reduce-total'
      pool: RedistributePool
      deficit: number
      sourceLabel: string
      newSumBefore: number
      newTotal: number
    }

const EMPTY_NEW_CATEGORY: CategoryDraft = {
  name: '',
  budgetCode: UNIQUE_BUDGET_CODES[0],
  allocatedKrw: 0
}

interface Options {
  project: Project
  inclusions: OpsBudgetInclusion[]
  currentUser: { uid: string; name: string; email: string }
  readOnly: boolean
}

export function useOpsBudgetCategoryEditor({
  project,
  inclusions,
  currentUser,
  readOnly
}: Options) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const update = useUpdateOpsBudgetCategories()
  const deleteCategory = useDeleteCategoryWithInclusions()

  const categories = useMemo(
    () => sortCategories(project.opsBudget?.categories),
    [project.opsBudget?.categories]
  )
  const totalKrw = project.opsBudget?.totalKrw ?? 0
  const usdToKrwRate = resolveUsdToKrwRate(project)
  const sumAllocated = categories.reduce((s, c) => s + c.allocatedKrw, 0)
  const totals = useMemo(
    () => computeCategoryTotals(categories, inclusions, usdToKrwRate),
    [categories, inclusions, usdToKrwRate]
  )
  const includedByCategory = useMemo(
    () => includedKrwByCategory(inclusions, usdToKrwRate),
    [inclusions, usdToKrwRate]
  )

  const [editingTotal, setEditingTotal] = useState(false)
  const [tempTotal, setTempTotal] = useState<number>(totalKrw)

  const [draft, setDraft] = useState<OpsBudgetCategory | null>(null)
  const [adding, setAdding] = useState(false)
  const [newCategory, setNewCategory] = useState<CategoryDraft>(EMPTY_NEW_CATEGORY)

  const [redistributeState, setRedistributeState] = useState<RedistributeState | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<ConfirmAction | null>(null)

  const persist = (next: OpsBudgetCategory[], nextTotal?: number) =>
    new Promise<void>((resolve, reject) =>
      update.mutate(
        {
          projectId: project.id,
          categories: next,
          ...(nextTotal !== undefined ? { totalKrw: nextTotal } : {}),
          updatedBy: currentUser
        },
        {
          onSuccess: () => resolve(),
          onError: (err) => {
            toast({
              variant: 'danger',
              message: `${t('common.saveError')}: ${(err as Error).message}`
            })
            reject(err)
          }
        }
      )
    )

  const persistQuietly = async (next: OpsBudgetCategory[], nextTotal?: number) => {
    try {
      await persist(next, nextTotal)
      return true
    } catch {
      return false
    }
  }

  const toastBlockedRedistribution = (check: RedistributionCheck) => {
    if (check.kind === 'noOthers') {
      toast({ variant: 'danger', message: t('dashboard.opsBudget.cannotRedistributeNoOthers') })
    } else if (check.kind === 'insufficient') {
      toast({
        variant: 'danger',
        message: t('dashboard.opsBudget.insufficientPoolCapacity', {
          deficit: check.deficit.toLocaleString('en-US'),
          available: check.available.toLocaleString('en-US')
        })
      })
    }
  }

  const startEditTotal = () => {
    setTempTotal(totalKrw)
    setEditingTotal(true)
  }

  const cancelEditTotal = () => {
    setEditingTotal(false)
    setTempTotal(totalKrw)
  }

  const saveTotal = async () => {
    const safeTotal = Math.max(0, Math.floor(tempTotal) || 0)
    if (safeTotal === totalKrw) {
      setEditingTotal(false)
      return
    }
    const check =
      safeTotal > 0 ? checkTotalReduction(categories, safeTotal, includedByCategory) : null
    if (check?.kind === 'belowIncluded') {
      toast({
        variant: 'danger',
        message: t('dashboard.opsBudget.totalBelowIncluded', {
          amount: check.includedKrw.toLocaleString('en-US')
        })
      })
      return
    }
    if (check?.kind === 'insufficient') {
      toastBlockedRedistribution(check)
      return
    }
    if (check?.kind === 'needed') {
      setRedistributeState({
        mode: 'reduce-total',
        pool: check.context.availablePool,
        deficit: check.context.deficit,
        newTotal: safeTotal,
        sourceLabel: t('dashboard.opsBudget.reduceTotalSource', {
          from: totalKrw.toLocaleString('en-US'),
          to: safeTotal.toLocaleString('en-US')
        }),
        newSumBefore: check.context.newSum
      })
      return
    }
    if (await persistQuietly(categories, safeTotal)) setEditingTotal(false)
  }

  const closeAddForm = () => {
    setAdding(false)
    setNewCategory(EMPTY_NEW_CATEGORY)
  }

  const saveNewCategory = async () => {
    const name = newCategory.name.trim()
    if (!name) {
      toast({ variant: 'danger', message: t('dashboard.opsBudget.nameRequired') })
      return
    }
    const draftCategory: OpsBudgetCategory = {
      id: newCategoryId(),
      name,
      budgetCode: newCategory.budgetCode,
      allocatedKrw: newCategory.allocatedKrw,
      sortIndex: categories.length,
      color: paletteColor(categories.length)
    }

    if (newCategory.allocatedKrw > 0) {
      const cap = effectiveTotalKrw(totalKrw, categories)
      const check = checkRedistribution(categories, draftCategory, cap, includedByCategory)
      if (check.kind === 'noOthers' || check.kind === 'insufficient') {
        toastBlockedRedistribution(check)
        return
      }
      if (check.kind === 'needed') {
        setRedistributeState({
          mode: 'add',
          pool: check.context.availablePool,
          deficit: check.context.deficit,
          sourceLabel: t('dashboard.opsBudget.addCategorySource', {
            name: draftCategory.name,
            amount: newCategory.allocatedKrw.toLocaleString('en-US')
          }),
          newSumBefore: check.context.newSum,
          totalKrw: cap,
          draftCategory
        })
        return
      }
    }

    if (await persistQuietly([...categories, draftCategory])) closeAddForm()
  }

  const startEdit = (category: OpsBudgetCategory) => setDraft({ ...category })
  const cancelEdit = () => setDraft(null)

  const saveEdit = async () => {
    if (!draft) return
    if (!draft.name.trim()) {
      toast({ variant: 'danger', message: t('dashboard.opsBudget.nameRequired') })
      return
    }

    const original = categories.find((c) => c.id === draft.id)
    const included = includedByCategory.get(draft.id) ?? 0
    if (original && draft.allocatedKrw < original.allocatedKrw && draft.allocatedKrw < included) {
      toast({
        variant: 'danger',
        message: t('dashboard.opsBudget.allocationBelowIncluded', {
          amount: included.toLocaleString('en-US')
        })
      })
      return
    }
    const allocationIncreased = !original || draft.allocatedKrw > original.allocatedKrw
    if (allocationIncreased) {
      const cap = effectiveTotalKrw(totalKrw, categories)
      const check = checkRedistribution(categories, draft, cap, includedByCategory)
      if (check.kind === 'noOthers' || check.kind === 'insufficient') {
        toastBlockedRedistribution(check)
        return
      }
      if (check.kind === 'needed') {
        setRedistributeState({
          mode: 'edit',
          pool: check.context.availablePool,
          deficit: check.context.deficit,
          sourceLabel: t('dashboard.opsBudget.editCategorySource', {
            name: draft.name,
            from: (original?.allocatedKrw ?? 0).toLocaleString('en-US'),
            to: draft.allocatedKrw.toLocaleString('en-US')
          }),
          newSumBefore: check.context.newSum,
          totalKrw: cap,
          draftCategory: draft
        })
        return
      }
    }

    if (await persistQuietly(categories.map((c) => (c.id === draft.id ? draft : c)))) {
      setDraft(null)
    }
  }

  const removeCategory = (category: OpsBudgetCategory) => {
    const refs = inclusions.filter((i) => i.categoryId === category.id).length
    setConfirmRemove({
      title: t('dashboard.opsBudget.deleteCategoryTitle'),
      message:
        refs > 0
          ? t('dashboard.opsBudget.deleteWithInclusions', { count: refs })
          : t('dashboard.opsBudget.confirmDelete', { name: category.name }),
      confirmLabel: t('common.delete'),
      tone: 'danger',
      run: async () => {
        try {
          await deleteCategory.mutateAsync({
            projectId: project.id,
            categoryId: category.id,
            nextCategories: categories
              .filter((c) => c.id !== category.id)
              .map((c, i) => ({ ...c, sortIndex: i })),
            updatedBy: currentUser
          })
        } catch (err) {
          toast({
            variant: 'danger',
            message: `${t('common.saveError')}: ${(err as Error).message}`
          })
          throw err
        }
      }
    })
  }

  const applyRedistribution = async (deductions: Record<string, number>) => {
    if (!redistributeState) return
    const withDeductions = categories.map((c) => {
      const deduction = deductions[c.id] ?? 0
      return deduction > 0 ? { ...c, allocatedKrw: c.allocatedKrw - deduction } : c
    })

    if (redistributeState.mode === 'reduce-total') {
      if (await persistQuietly(withDeductions, redistributeState.newTotal)) {
        setRedistributeState(null)
        setEditingTotal(false)
      }
      return
    }
    const { draftCategory } = redistributeState
    if (redistributeState.mode === 'add') {
      if (await persistQuietly([...withDeductions, draftCategory])) {
        setRedistributeState(null)
        closeAddForm()
      }
      return
    }
    const next = withDeductions.map((c) => (c.id === draftCategory.id ? draftCategory : c))
    if (await persistQuietly(next)) {
      setRedistributeState(null)
      setDraft(null)
    }
  }

  const deletingId = deleteCategory.isPending ? deleteCategory.variables?.categoryId : undefined

  return {
    readOnly,
    categories,
    totals,
    totalKrw,
    sumAllocated,
    isSaving: update.isPending,
    deletingId,
    total: {
      editing: editingTotal,
      value: tempTotal,
      setValue: setTempTotal,
      start: startEditTotal,
      cancel: cancelEditTotal,
      save: saveTotal
    },
    edit: {
      draft,
      setDraft,
      start: startEdit,
      cancel: cancelEdit,
      save: saveEdit
    },
    add: {
      open: adding,
      value: newCategory,
      setValue: setNewCategory,
      start: () => setAdding(true),
      cancel: closeAddForm,
      save: saveNewCategory
    },
    remove: removeCategory,
    confirmRemove: {
      action: confirmRemove,
      close: () => setConfirmRemove(null)
    },
    redistribute: {
      state: redistributeState,
      apply: applyRedistribution,
      cancel: () => setRedistributeState(null)
    }
  }
}

export type OpsBudgetCategoryEditor = ReturnType<typeof useOpsBudgetCategoryEditor>
