import { useQuery } from '@tanstack/react-query'
import { collection, query, where, getAggregateFromServer, sum } from 'firebase/firestore'
import { db } from '@conference/firebase'
import { useProject } from '../contexts/ProjectContext'
import { useProjectRole } from './useProjectRole'
import { queryKeys } from './queries/queryKeys'
import {
  computeBudgetUsage,
  excludedUsd,
  IN_PROGRESS_STATUSES,
  SPENT_STATUSES,
  type BudgetUsage
} from '../lib/budgetUsage'
import type { RequestStatus } from '../types'
import { isStaff } from '../lib/roles'
import { resolveUsdToKrwRate } from '../components/dashboard/opsBudgetSelectors'
import { COLLECTIONS } from '../../functions/src/shared/collections'

export type { BudgetUsage }

async function sumRequests(
  projectId: string,
  statuses: readonly RequestStatus[]
): Promise<{ krw: number; usd: number }> {
  const q = query(
    collection(db, COLLECTIONS.requests),
    where('projectId', '==', projectId),
    where('status', 'in', [...statuses])
  )
  // Two separate aggregations: combining sums over different fields would
  // only count documents that carry both, and KRW-only requests have no
  // totalAmountUsd field.
  const krwSnap = await getAggregateFromServer(q, { total: sum('totalAmount') })
  const krw = (krwSnap.data().total as number | null) ?? 0
  try {
    const usdSnap = await getAggregateFromServer(q, { total: sum('totalAmountUsd') })
    return { krw, usd: (usdSnap.data().total as number | null) ?? 0 }
  } catch (err) {
    // The USD sum needs its own composite index; until it is deployed, fall
    // back to the KRW-only figure rather than hiding the banner entirely.
    console.warn('[useBudgetUsage] USD aggregation failed; using KRW only', err)
    return { krw, usd: 0 }
  }
}

function useBudgetSums() {
  const { currentProject } = useProject()
  const role = useProjectRole()
  const projectId = currentProject?.id
  // The aggregation spans every request in the project, which the security rules
  // only allow for staff roles. A plain member never sees the banner anyway.
  const canAggregate = role != null && isStaff(role)

  const { data: sums } = useQuery({
    queryKey: queryKeys.budget.usage(projectId!),
    queryFn: async () => {
      const [spent, inProgress] = await Promise.all([
        sumRequests(projectId!, SPENT_STATUSES),
        sumRequests(projectId!, IN_PROGRESS_STATUSES)
      ])
      return { spent, inProgress }
    },
    enabled: !!projectId && canAggregate
  })
  return { sums, currentProject, usdToKrwRate: resolveUsdToKrwRate(currentProject) }
}

export function useBudgetUsage(): BudgetUsage | null {
  const { sums, currentProject, usdToKrwRate } = useBudgetSums()
  const totalBudget = currentProject?.budgetConfig?.totalBudget || 0
  // null until loaded, so nothing shows 0% in the meantime.
  if (!sums) return null
  return computeBudgetUsage({
    ...sums,
    usdToKrwRate,
    totalBudget,
    warningThreshold: currentProject?.budgetWarningThreshold
  })
}

export function useExcludedUsd(): number {
  const { sums, usdToKrwRate } = useBudgetSums()
  return sums ? excludedUsd(sums.spent, sums.inProgress, usdToKrwRate) : 0
}
