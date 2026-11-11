import { useQuery } from '@tanstack/react-query'
import { collection, query, where, getAggregateFromServer, sum } from 'firebase/firestore'
import { db } from '@conference/firebase'
import { useProject } from '../contexts/ProjectContext'
import { useProjectRole } from './useProjectRole'
import { queryKeys } from './queries/queryKeys'
import { BUDGET_COUNTED_STATUSES } from '../lib/budgetStatuses'
import { computeBudgetUsage, type BudgetUsage } from '../lib/budgetUsage'
import { isStaff } from '../lib/roles'
import { resolveUsdToKrwRate } from '../components/dashboard/opsBudgetSelectors'

export type { BudgetUsage }

export function useBudgetUsage(): BudgetUsage | null {
  const { currentProject } = useProject()
  const role = useProjectRole()
  const projectId = currentProject?.id
  const totalBudget = currentProject?.budgetConfig?.totalBudget || 0
  const usdToKrwRate = resolveUsdToKrwRate(currentProject)
  // The aggregation spans every request in the project, which the security rules
  // only allow for staff roles. A plain member never sees the banner anyway.
  const canAggregate = role != null && isStaff(role)

  // Server-side sum aggregation — avoids fetching every request document
  // (which previously loaded the entire project's requests into memory).
  const { data: used = { krw: 0, usd: 0 } } = useQuery({
    queryKey: [...queryKeys.budget.usage(projectId!), usdToKrwRate > 0],
    queryFn: async () => {
      const q = query(
        collection(db, 'requests'),
        where('projectId', '==', projectId),
        where('status', 'in', [...BUDGET_COUNTED_STATUSES])
      )
      // Two separate aggregations: combining sums over different fields would
      // only count documents that carry both, and KRW-only requests have no
      // totalAmountUsd field.
      const krwSnap = await getAggregateFromServer(q, { total: sum('totalAmount') })
      const krw = (krwSnap.data().total as number | null) ?? 0
      if (usdToKrwRate <= 0) return { krw, usd: 0 }
      try {
        const usdSnap = await getAggregateFromServer(q, { total: sum('totalAmountUsd') })
        return { krw, usd: (usdSnap.data().total as number | null) ?? 0 }
      } catch (err) {
        // The USD sum needs its own composite index; until it is deployed, fall
        // back to the KRW-only figure rather than hiding the banner entirely.
        console.warn('[useBudgetUsage] USD aggregation failed; using KRW only', err)
        return { krw, usd: 0 }
      }
    },
    enabled: !!projectId && totalBudget > 0 && canAggregate,
    staleTime: 30_000
  })

  return computeBudgetUsage({
    usedKrw: used.krw,
    usedUsd: used.usd,
    usdToKrwRate,
    totalBudget,
    warningThreshold: currentProject?.budgetWarningThreshold
  })
}
