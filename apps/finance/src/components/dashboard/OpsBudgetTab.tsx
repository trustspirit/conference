import { useMemo, useState, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Banner, Skeleton } from 'trust-ui-react'
import { useAuth } from '../../contexts/AuthContext'
import { useProject } from '../../contexts/ProjectContext'
import {
  useOpsBudgetInclusions,
  useOpsBudgetIncludableItems
} from '../../hooks/queries/useOpsBudget'
import { resolveUsdToKrwRate, sortCategories } from './opsBudgetSelectors'
import OpsBudgetSummaryCards, { OpsBudgetSummaryCardsSkeleton } from './OpsBudgetSummaryCards'
import OpsBudgetCharts, { OPS_BUDGET_CHART_PANEL_HEIGHT } from './OpsBudgetCharts'
import OpsBudgetCategoryTable from './OpsBudgetCategoryTable'
import OpsBudgetItemPicker from './OpsBudgetItemPicker'
import OpsBudgetIncludedList from './OpsBudgetIncludedList'
import { TableSkeleton } from '../skeletons'
import Tabs, { type TabDef } from '../Tabs'
import { isProjectClosed } from '../../lib/projectClosed'

type PanelTab = 'picker' | 'included'

function TabLabel({ label, count }: { label: string; count: number }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {label}
      {count > 0 && (
        <Badge size="sm" variant="subtle" color="primary">
          {count}
        </Badge>
      )}
    </span>
  )
}

export function OpsBudgetTabSkeleton() {
  return (
    <div aria-busy="true">
      <OpsBudgetSummaryCardsSkeleton />
      <Skeleton
        width="100%"
        height={OPS_BUDGET_CHART_PANEL_HEIGHT}
        shape="rect"
        className="mt-6 rounded-lg"
      />
      <div className="mt-6">
        <TableSkeleton rows={4} columns={6} />
      </div>
    </div>
  )
}

export default function OpsBudgetTab() {
  const { t } = useTranslation()
  const { appUser } = useAuth()
  const { currentProject } = useProject()
  const projectId = currentProject?.id

  const inclusions = useOpsBudgetInclusions(projectId)
  const includable = useOpsBudgetIncludableItems(projectId)

  const categories = useMemo(
    () => sortCategories(currentProject?.opsBudget?.categories),
    [currentProject?.opsBudget?.categories]
  )
  const usdToKrwRate = resolveUsdToKrwRate(currentProject)
  const [panelTab, setPanelTab] = useState<PanelTab>('picker')
  const pickerRef = useRef<HTMLDivElement>(null)

  const currentUser = useMemo(
    () =>
      appUser
        ? { uid: appUser.uid, name: appUser.displayName || appUser.name, email: appUser.email }
        : null,
    [appUser]
  )

  if (inclusions.error) {
    return (
      <Banner
        status="danger"
        role="alert"
        title={t('common.loadError')}
        description={(inclusions.error as Error).message}
      />
    )
  }
  if (!currentProject || !currentUser || !inclusions.data) return <OpsBudgetTabSkeleton />

  const incData = inclusions.data
  const readOnly = isProjectClosed(currentProject)

  const panelTabs: TabDef<PanelTab>[] = [
    {
      key: 'picker',
      label: (
        <TabLabel label={t('dashboard.opsBudget.panelTabPicker')} count={includable.data.length} />
      )
    },
    {
      key: 'included',
      label: <TabLabel label={t('dashboard.opsBudget.panelTabIncluded')} count={incData.length} />
    }
  ]

  return (
    <div>
      <OpsBudgetSummaryCards
        categories={categories}
        inclusions={incData}
        unassignedCount={includable.data.length}
        usdToKrwRate={usdToKrwRate}
        onJumpToPicker={() => {
          setPanelTab('picker')
          pickerRef.current?.scrollIntoView({ behavior: 'smooth' })
        }}
      />

      <OpsBudgetCharts categories={categories} inclusions={incData} usdToKrwRate={usdToKrwRate} />

      <OpsBudgetCategoryTable
        key={currentProject.id}
        project={currentProject}
        inclusions={incData}
        currentUser={currentUser}
        readOnly={readOnly}
      />

      <div ref={pickerRef} className="mt-6 scroll-mt-4">
        <Tabs<PanelTab> tabs={panelTabs} active={panelTab} onChange={setPanelTab} />
        <div className="mt-4">
          {panelTab === 'picker' && (
            <OpsBudgetItemPicker
              key={currentProject.id}
              project={currentProject}
              currentUser={currentUser}
              readOnly={readOnly}
            />
          )}
          {panelTab === 'included' && (
            <OpsBudgetIncludedList
              key={currentProject.id}
              projectId={currentProject.id}
              categories={categories}
              inclusions={incData}
              usdToKrwRate={usdToKrwRate}
              readOnly={readOnly}
            />
          )}
        </div>
      </div>
    </div>
  )
}
