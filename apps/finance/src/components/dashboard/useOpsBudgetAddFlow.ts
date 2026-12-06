import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from 'trust-ui-react'
import {
  useAddInclusion,
  useLiveOpsBudgetInclusions,
  useUpdateOpsBudgetCategories,
  type AnnotatedOperationsItem
} from '../../hooks/queries/useOpsBudget'
import type { OpsBudgetCategory, Project } from '../../types'
import {
  checkRedistribution,
  effectiveTotalKrw,
  newCategoryId,
  paletteColor,
  resolveUsdToKrwRate,
  sortCategories
} from './opsBudgetSelectors'
import {
  applyOverflowDeductions,
  checkCategoryOverflow,
  groupItemsByCode,
  includedKrwByCategory,
  includedWithPairs,
  partitionByCategoryMatch,
  pickerItemId,
  remainingPool,
  type CategoryOverflow,
  type ResolvedPair
} from './opsBudgetPickerModel'

interface DisambiguateState {
  queue: AnnotatedOperationsItem[]
  resolved: ResolvedPair[]
  /** budgetCode → categoryId chosen with "apply to all matching". */
  codeResolution: Map<number, string>
}

interface CreateCategoryFlowState {
  pendingCodes: number[]
  itemsByCode: Map<number, AnnotatedOperationsItem[]>
  resolved: ResolvedPair[]
}

interface PendingNewCategory {
  category: OpsBudgetCategory
  itemsForThisCode: AnnotatedOperationsItem[]
  effectiveTotalKrw: number
}

interface OverflowPlan {
  pairs: ResolvedPair[]
  pending: Array<CategoryOverflow & { sourceLabel: string }>
  appliedDeductions: Record<string, Record<string, number>>
}

/** Phases still to run after the overflow modal queue resolves. */
interface DeferredPhases {
  ambiguous: AnnotatedOperationsItem[]
  uncategorized: AnnotatedOperationsItem[]
}

interface Options {
  project: Project
  currentUser: { uid: string; name: string; email: string }
  onSelectionChange: (ids: Set<string>) => void
}

/**
 * The "add selected" pipeline. One click can open up to three modal flows in order:
 * category-overflow redistribution → choose between categories sharing a code →
 * create a missing category (optionally followed by total-budget redistribution).
 * Only one modal is shown at a time.
 */
export function useOpsBudgetAddFlow({ project, currentUser, onSelectionChange }: Options) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const projectId = project.id
  const categories = useMemo(
    () => sortCategories(project.opsBudget?.categories),
    [project.opsBudget?.categories]
  )
  const totalKrw = project.opsBudget?.totalKrw ?? 0
  const usdToKrwRate = resolveUsdToKrwRate(project)

  const inclusions = useLiveOpsBudgetInclusions(projectId)
  const add = useAddInclusion()
  const updateCategories = useUpdateOpsBudgetCategories()

  const includedByCategory = useMemo(
    () => includedKrwByCategory(inclusions.data ?? [], usdToKrwRate),
    [inclusions.data, usdToKrwRate]
  )

  const [disambig, setDisambig] = useState<DisambiguateState | null>(null)
  const [createFlow, setCreateFlow] = useState<CreateCategoryFlowState | null>(null)
  const [pendingNewCategory, setPendingNewCategory] = useState<PendingNewCategory | null>(null)
  const [overflowPlan, setOverflowPlan] = useState<OverflowPlan | null>(null)
  // Categories made earlier in this create pass already own their items, though not yet included.
  const includedWithResolved = useMemo(
    () => includedWithPairs(includedByCategory, createFlow?.resolved ?? [], usdToKrwRate),
    [includedByCategory, createFlow, usdToKrwRate]
  )
  // A ref, not state: it only carries work between async steps and never affects rendering.
  const deferredRef = useRef<DeferredPhases | null>(null)

  const toastSaveError = (err: unknown) =>
    toast({ variant: 'danger', message: `${t('common.saveError')}: ${(err as Error).message}` })

  const submitRaw = async (pairs: ResolvedPair[]): Promise<Set<string>> => {
    const results = await Promise.allSettled(
      pairs.map(({ item, categoryId }) =>
        add.mutateAsync({
          projectId,
          categoryId,
          requestId: item.requestId,
          itemIndex: item.itemIndex,
          snapshot: item.snapshot,
          addedBy: currentUser
        })
      )
    )
    const failedIds = new Set<string>()
    let okCount = 0
    let permissionDenied = false
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') {
        okCount++
        return
      }
      failedIds.add(pickerItemId(pairs[i].item))
      if ((r.reason as { code?: string })?.code === 'permission-denied') permissionDenied = true
    })
    if (okCount) {
      toast({
        variant: 'success',
        message: t('dashboard.opsBudget.addedCount', { count: okCount })
      })
    }
    if (permissionDenied) toast({ variant: 'danger', message: t('common.permissionDenied') })
    else if (failedIds.size) {
      toast({
        variant: 'danger',
        message: t('dashboard.opsBudget.addFailedCount', { count: failedIds.size })
      })
    }
    return failedIds
  }

  const startCreateFlow = (items: AnnotatedOperationsItem[]) => {
    const itemsByCode = groupItemsByCode(items)
    setCreateFlow({ pendingCodes: Array.from(itemsByCode.keys()), itemsByCode, resolved: [] })
  }

  const startDisambigFlow = (
    items: AnnotatedOperationsItem[],
    uncategorized: AnnotatedOperationsItem[]
  ) => {
    deferredRef.current = { ambiguous: [], uncategorized }
    setDisambig({ queue: items, resolved: [], codeResolution: new Map() })
  }

  const runDeferredCreatePhase = () => {
    const deferred = deferredRef.current
    deferredRef.current = null
    if (deferred?.uncategorized.length) startCreateFlow(deferred.uncategorized)
  }

  /** Submits, or opens the overflow modal queue; failed ids are what should stay selected. */
  const submitWithOverflowCheck = async (
    pairs: ResolvedPair[]
  ): Promise<{ failedIds: Set<string>; overflowQueued: boolean }> => {
    const check = checkCategoryOverflow(pairs, categories, includedByCategory, usdToKrwRate)
    if (check.kind === 'ok') return { failedIds: await submitRaw(pairs), overflowQueued: false }
    if (check.kind === 'blocked') {
      toast({
        variant: 'danger',
        message: t('dashboard.opsBudget.cannotAddOverCategoryCap', {
          name: check.categoryName,
          overflow: check.overflow.toLocaleString('en-US'),
          available: check.available.toLocaleString('en-US')
        })
      })
      return { failedIds: new Set(pairs.map((p) => pickerItemId(p.item))), overflowQueued: false }
    }
    setOverflowPlan({
      pairs,
      pending: check.overflows.map((o) => ({
        ...o,
        sourceLabel: t('dashboard.opsBudget.categoryOverflowSource', {
          name: o.categoryName,
          overflow: o.overflow.toLocaleString('en-US')
        })
      })),
      appliedDeductions: {}
    })
    return { failedIds: new Set(), overflowQueued: true }
  }

  const finalizeOverflowPlan = async (plan: OverflowPlan) => {
    // No modal left, but stay busy so nothing else opens on the pre-save categories.
    setOverflowPlan({ ...plan, pending: [] })
    try {
      await updateCategories.mutateAsync({
        projectId,
        categories: applyOverflowDeductions(categories, plan.appliedDeductions),
        updatedBy: currentUser
      })
      onSelectionChange(await submitRaw(plan.pairs))
    } catch (err) {
      toastSaveError(err)
      return
    } finally {
      setOverflowPlan(null)
    }

    const deferred = deferredRef.current
    deferredRef.current = null
    if (deferred?.ambiguous.length) {
      startDisambigFlow(deferred.ambiguous, deferred.uncategorized)
    } else if (deferred?.uncategorized.length) {
      startCreateFlow(deferred.uncategorized)
    }
  }

  const applyOverflow = async (overflowCategoryId: string, deductions: Record<string, number>) => {
    if (!overflowPlan) return
    const appliedDeductions = {
      ...overflowPlan.appliedDeductions,
      [overflowCategoryId]: deductions
    }
    const pending = overflowPlan.pending.slice(1)
    if (pending.length > 0) {
      setOverflowPlan({ ...overflowPlan, pending, appliedDeductions })
      return
    }
    await finalizeOverflowPlan({ ...overflowPlan, pending: [], appliedDeductions })
  }

  const skipOverflow = (overflowCategoryId: string) => {
    if (!overflowPlan) return
    const pairs = overflowPlan.pairs.filter((p) => p.categoryId !== overflowCategoryId)
    const pending = overflowPlan.pending.slice(1)
    if (pending.length === 0) {
      void finalizeOverflowPlan({ ...overflowPlan, pairs, pending: [] })
    } else {
      setOverflowPlan({ ...overflowPlan, pairs, pending })
    }
  }

  const addSelected = async (targets: AnnotatedOperationsItem[]) => {
    if (targets.length === 0) return
    const { resolved, ambiguous, uncategorized } = partitionByCategoryMatch(targets, categories)

    if (resolved.length > 0) {
      const { failedIds, overflowQueued } = await submitWithOverflowCheck(resolved)
      if (overflowQueued) {
        deferredRef.current = { ambiguous, uncategorized }
        return
      }
      onSelectionChange(
        new Set([...failedIds, ...[...ambiguous, ...uncategorized].map(pickerItemId)])
      )
    }
    if (ambiguous.length > 0) {
      startDisambigFlow(ambiguous, uncategorized)
      return
    }
    if (uncategorized.length > 0) startCreateFlow(uncategorized)
  }

  const chooseCategory = async (categoryId: string, applyToAll: boolean) => {
    if (!disambig) return
    const [current, ...remaining] = disambig.queue
    const codeResolution = new Map(disambig.codeResolution)
    if (applyToAll) codeResolution.set(current.snapshot.budgetCode, categoryId)

    const stillPending: AnnotatedOperationsItem[] = []
    const resolved: ResolvedPair[] = [...disambig.resolved, { item: current, categoryId }]
    for (const it of remaining) {
      const auto = codeResolution.get(it.snapshot.budgetCode)
      if (auto) resolved.push({ item: it, categoryId: auto })
      else stillPending.push(it)
    }

    if (stillPending.length > 0) {
      setDisambig({ queue: stillPending, resolved, codeResolution })
      return
    }
    setDisambig(null)
    const { failedIds } = await submitWithOverflowCheck(resolved)
    onSelectionChange(failedIds)
    runDeferredCreatePhase()
  }

  const skipDisambiguation = async () => {
    if (!disambig) return
    const [, ...remaining] = disambig.queue
    if (remaining.length > 0) {
      setDisambig({ ...disambig, queue: remaining })
      return
    }
    setDisambig(null)
    if (disambig.resolved.length > 0) {
      const { failedIds } = await submitWithOverflowCheck(disambig.resolved)
      onSelectionChange(failedIds)
    } else {
      onSelectionChange(new Set())
    }
    runDeferredCreatePhase()
  }

  const finishCreateFlow = async (resolved: ResolvedPair[]) => {
    setCreateFlow(null)
    if (resolved.length === 0) {
      onSelectionChange(new Set())
      return
    }
    const { failedIds } = await submitWithOverflowCheck(resolved)
    onSelectionChange(failedIds)
  }

  const persistNewCategoryAndAdvance = async (
    newCategory: OpsBudgetCategory,
    deductions: Record<string, number>,
    itemsForCode: AnnotatedOperationsItem[]
  ) => {
    if (!createFlow) return
    const updatedCategories: OpsBudgetCategory[] = [
      ...categories.map((c) =>
        deductions[c.id] ? { ...c, allocatedKrw: c.allocatedKrw - deductions[c.id] } : c
      ),
      newCategory
    ]
    try {
      await updateCategories.mutateAsync({
        projectId,
        categories: updatedCategories,
        updatedBy: currentUser
      })
    } catch (err) {
      toastSaveError(err)
      return
    }
    const resolved = [
      ...createFlow.resolved,
      ...itemsForCode.map((item) => ({ item, categoryId: newCategory.id }))
    ]
    const pendingCodes = createFlow.pendingCodes.filter((c) => c !== newCategory.budgetCode)
    if (pendingCodes.length === 0) await finishCreateFlow(resolved)
    else setCreateFlow({ ...createFlow, pendingCodes, resolved })
  }

  const createCategory = async (
    name: string,
    allocatedKrw: number,
    budgetCode: number,
    itemsForCode: AnnotatedOperationsItem[]
  ) => {
    const newCategory: OpsBudgetCategory = {
      id: newCategoryId(),
      name,
      budgetCode,
      allocatedKrw,
      sortIndex: categories.length,
      color: paletteColor(categories.length)
    }
    const cap = effectiveTotalKrw(totalKrw, categories)
    const check = checkRedistribution(categories, newCategory, cap, includedWithResolved)
    if (check.kind === 'noOthers') {
      toast({ variant: 'danger', message: t('dashboard.opsBudget.cannotRedistributeNoOthers') })
      return
    }
    if (check.kind === 'insufficient') {
      toast({
        variant: 'danger',
        message: t('dashboard.opsBudget.insufficientPoolCapacity', {
          deficit: check.deficit.toLocaleString('en-US'),
          available: check.available.toLocaleString('en-US')
        })
      })
      return
    }
    if (check.kind === 'needed') {
      setPendingNewCategory({
        category: newCategory,
        itemsForThisCode: itemsForCode,
        effectiveTotalKrw: cap
      })
      return
    }
    await persistNewCategoryAndAdvance(newCategory, {}, itemsForCode)
  }

  const applyNewCategoryRedistribution = async (deductions: Record<string, number>) => {
    if (!pendingNewCategory) return
    const { category, itemsForThisCode } = pendingNewCategory
    setPendingNewCategory(null)
    await persistNewCategoryAndAdvance(category, deductions, itemsForThisCode)
  }

  const skipCreateCategory = (code: number) => {
    if (!createFlow) return
    const pendingCodes = createFlow.pendingCodes.filter((c) => c !== code)
    if (pendingCodes.length === 0) void finishCreateFlow(createFlow.resolved)
    else setCreateFlow({ ...createFlow, pendingCodes })
  }

  const currentOverflow = overflowPlan?.pending[0]

  return {
    categories,
    usdToKrwRate,
    includedWithResolved,
    busy: add.isPending || !!overflowPlan || !!createFlow || !!pendingNewCategory || !!disambig,
    savingCategories: updateCategories.isPending,
    addSelected,
    overflow: {
      current:
        overflowPlan && currentOverflow
          ? {
              ...currentOverflow,
              pool: remainingPool(currentOverflow.pool, overflowPlan.appliedDeductions)
            }
          : null,
      apply: applyOverflow,
      skip: skipOverflow
    },
    disambiguation: {
      current: !overflowPlan ? (disambig?.queue[0] ?? null) : null,
      choose: chooseCategory,
      skip: skipDisambiguation
    },
    newCategoryRedistribution: {
      pending: !overflowPlan && !disambig ? pendingNewCategory : null,
      apply: applyNewCategoryRedistribution,
      /** Returns to the create-category modal, which is still queued. */
      cancel: () => setPendingNewCategory(null)
    },
    createCategoryFlow: {
      currentCode:
        !pendingNewCategory && !overflowPlan && !disambig
          ? (createFlow?.pendingCodes[0] ?? null)
          : null,
      itemsFor: (code: number) => createFlow?.itemsByCode.get(code) ?? [],
      create: createCategory,
      skip: skipCreateCategory
    }
  }
}

export type OpsBudgetAddFlow = ReturnType<typeof useOpsBudgetAddFlow>
