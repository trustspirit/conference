import { Button, Checkbox, useToast } from 'trust-ui-react'
import { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { useProject } from '../contexts/ProjectContext'
import { useProjectRole } from '../hooks/useProjectRole'
import {
  useInfiniteSettlements,
  fetchRequestDatesByIds,
  fetchSettlementsByBatchIds
} from '../hooks/queries/useSettlements'
import {
  exportSettlementsByBudgetCodeCsv,
  getSettlementCsvColumnLabel,
  DEFAULT_SETTLEMENT_CSV_COLUMNS,
  OPTIONAL_SETTLEMENT_CSV_COLUMNS,
  type SettlementCsvColumnKey
} from '../lib/csvExport'
import CsvExportDialog from '../components/CsvExportDialog'
import DecisionBar, { DecisionBarSpacer } from '../components/DecisionBar'
import type { Settlement } from '../types'
import { can } from '../lib/permissions'
import { settlementCommitteeScope } from '../lib/roles'
import Layout from '../components/Layout'
import EmptyState from '../components/EmptyState'
import LoadErrorBanner from '../components/LoadErrorBanner'
import PageHeader from '../components/PageHeader'
import InfiniteScrollSentinel from '../components/InfiniteScrollSentinel'
import FinanceTable from '../components/table/FinanceTable'
import { TableSkeleton, TextSkeleton } from '../components/skeletons'
import { formatTotals } from '../lib/currency'
import CorporateCardBadge from '../components/settlement/CorporateCardBadge'
import CommitteeFilter, { type CommitteeFilterValue } from '../components/CommitteeFilter'
import { groupByBatch, type BatchGroup } from '../components/settlement/groupByBatch'
import { cn } from '../lib/cn'

type Selection = { all: true } | { all: false; ids: Set<string> }
const NONE: Selection = { all: false, ids: new Set() }

async function loadBatchesForExport(
  projectId: string,
  batchIds: Set<string>,
  loaded: Settlement[],
  committee: CommitteeFilterValue
): Promise<Settlement[]> {
  const fetched = await fetchSettlementsByBatchIds(
    projectId,
    loaded.filter((s) => s.batchId && batchIds.has(s.batchId)).map((s) => s.batchId),
    committee === 'all' ? undefined : committee
  )
  const legacy = loaded.filter((s) => !s.batchId && batchIds.has(s.id))
  const byId = new Map([...fetched, ...legacy].map((s) => [s.id, s]))
  return [...byId.values()].filter((s) => committee === 'all' || s.committee === committee)
}

export default function SettlementListPage() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { currentProject } = useProject()
  const projectRole = useProjectRole() ?? 'user'
  const canProcess = can(projectRole, 'settlement.create')
  const [searchParams, setSearchParams] = useSearchParams()
  const committeeScope = settlementCommitteeScope(projectRole)
  const committeeFilter: CommitteeFilterValue =
    committeeScope ?? (searchParams.get('committee') as CommitteeFilterValue | null) ?? 'all'
  const {
    data,
    isLoading: loading,
    error,
    isFetchNextPageError,
    refetch,
    isFetching,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage
  } = useInfiniteSettlements(
    currentProject?.id,
    committeeFilter === 'all' ? undefined : committeeFilter
  )

  const settlements = useMemo(() => data?.pages.flatMap((p) => p.items) ?? [], [data])
  const batches = useMemo(() => groupByBatch(settlements), [settlements])

  // "All" stays a mode rather than a snapshot so batches loaded later by
  // infinite scroll are selected too.
  const [selection, setSelection] = useState<Selection>(NONE)
  const selectedBatchIds = useMemo(
    () => (selection.all ? new Set(batches.map((b) => b.batchId)) : selection.ids),
    [selection, batches]
  )
  const allBatchesSelected =
    batches.length > 0 && batches.every((b) => selectedBatchIds.has(b.batchId))
  const someBatchesSelected = selectedBatchIds.size > 0 && !allBatchesSelected

  const [exportDialogOpen, setExportDialogOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  const changeCommitteeFilter = (next: CommitteeFilterValue) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'all') params.delete('committee')
    else params.set('committee', next)
    setSearchParams(params, { replace: true })
    setSelection(NONE)
  }

  const toggleAllBatches = () => setSelection(allBatchesSelected ? NONE : { all: true })

  const toggleBatch = (batchId: string) => {
    const ids = new Set(selectedBatchIds)
    if (ids.has(batchId)) ids.delete(batchId)
    else ids.add(batchId)
    setSelection({ all: false, ids })
  }

  const handleExportSettlements = async (selectedOptionals: Set<string>) => {
    if (isExporting || !currentProject) return
    setIsExporting(true)
    try {
      const toExport = await loadBatchesForExport(
        currentProject.id,
        selectedBatchIds,
        settlements,
        committeeFilter
      )
      const allRequestIds = [...new Set(toExport.flatMap((s) => s.requestIds))]
      const requestDateMap = await fetchRequestDatesByIds(allRequestIds)
      const columns = [
        ...DEFAULT_SETTLEMENT_CSV_COLUMNS,
        ...(selectedOptionals as Set<SettlementCsvColumnKey>)
      ]
      exportSettlementsByBudgetCodeCsv(toExport, requestDateMap, columns)
      setSelection(NONE)
      setExportDialogOpen(false)
    } catch (err) {
      console.error('Settlement CSV export failed:', err)
      toast({ variant: 'danger', message: t('settlement.exportFailed') })
    } finally {
      setIsExporting(false)
    }
  }

  const payeeLabel = (b: BatchGroup) =>
    b.payees.length === 1 ? b.payees[0] : `${t('settlement.multiPayee')} (${b.payees.length})`

  const reportHref = (id: string) =>
    committeeFilter === 'all'
      ? `/admin/settlement/${id}`
      : `/admin/settlement/${id}?committee=${committeeFilter}`

  const committeeLabel = (b: BatchGroup) =>
    b.committees.length === 1 ? t(`committee.${b.committees[0]}Short`) : '-'

  return (
    <Layout>
      <PageHeader
        title={t('settlement.listTitle')}
        actions={[
          {
            label:
              selectedBatchIds.size > 0
                ? `${t('common.exportCsv')} (${selectedBatchIds.size})`
                : t('common.exportCsv'),
            onClick: () => setExportDialogOpen(true),
            disabled: selectedBatchIds.size === 0
          },
          ...(canProcess
            ? [
                {
                  label: t('settlement.newSettlement'),
                  to: '/admin/settlement/new',
                  variant: 'primary' as const
                }
              ]
            : [])
        ]}
      />

      {!committeeScope && (
        <CommitteeFilter
          value={committeeFilter}
          onChange={changeCommitteeFilter}
          className="mb-4"
        />
      )}

      {loading ? (
        <TableSkeleton
          columns={[
            { label: '', className: 'w-10' },
            t('settlement.settlementDate'),
            t('field.payee'),
            t('field.committee'),
            { label: t('field.totalAmount'), align: 'right' },
            { label: t('settlement.requestCount'), align: 'center' },
            ''
          ]}
          cells={[
            <TextSkeleton key="check" w={1} />,
            <TextSkeleton key="date" w={5} />,
            <TextSkeleton key="payee" w={3} />,
            <TextSkeleton key="committee" w={2} />,
            <TextSkeleton key="amount" w={5} />,
            <TextSkeleton key="count" w={2} />,
            <TextSkeleton key="report" w={3} className="text-sm" />
          ]}
          cardsClassName="space-y-2"
          card={
            <div className="finance-panel flex items-start gap-3 rounded-lg p-3">
              <TextSkeleton w={1} className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex items-start justify-between gap-2">
                  <TextSkeleton w={4} className="text-sm font-medium" />
                  <TextSkeleton w={5} className="text-xs" />
                </div>
                <div className="flex items-start justify-between gap-3 text-sm">
                  <TextSkeleton w={5} />
                  <TextSkeleton w={5} />
                </div>
              </div>
            </div>
          }
        />
      ) : error && !data ? (
        <LoadErrorBanner onRetry={() => refetch()} retrying={isFetching} />
      ) : batches.length === 0 ? (
        <EmptyState
          title={t('settlement.noSettlements')}
          description={t('settlement.description')}
        />
      ) : (
        <>
          <div className="hidden sm:block">
            <FinanceTable>
              <FinanceTable.Head>
                <tr>
                  <FinanceTable.Th className="w-10">
                    <Checkbox
                      checked={allBatchesSelected}
                      indeterminate={someBatchesSelected}
                      onChange={toggleAllBatches}
                      aria-label={t('settlement.selectAll')}
                    />
                  </FinanceTable.Th>
                  <FinanceTable.Th>{t('settlement.settlementDate')}</FinanceTable.Th>
                  <FinanceTable.Th>{t('field.payee')}</FinanceTable.Th>
                  <FinanceTable.Th>{t('field.committee')}</FinanceTable.Th>
                  <FinanceTable.Th align="right">{t('field.totalAmount')}</FinanceTable.Th>
                  <FinanceTable.Th align="center">{t('settlement.requestCount')}</FinanceTable.Th>
                  <FinanceTable.Th align="center">
                    <span className="sr-only">{t('settlement.report')}</span>
                  </FinanceTable.Th>
                </tr>
              </FinanceTable.Head>
              <FinanceTable.Body>
                {batches.map((b) => (
                  <FinanceTable.Row key={b.batchId} selected={selectedBatchIds.has(b.batchId)}>
                    <FinanceTable.Td>
                      <Checkbox
                        checked={selectedBatchIds.has(b.batchId)}
                        onChange={() => toggleBatch(b.batchId)}
                        aria-label={payeeLabel(b)}
                      />
                    </FinanceTable.Td>
                    <FinanceTable.Td className="tabular-nums">{b.date}</FinanceTable.Td>
                    <FinanceTable.Td>
                      {payeeLabel(b)}
                      {b.isCorporateCard && <CorporateCardBadge />}
                    </FinanceTable.Td>
                    <FinanceTable.Td>{committeeLabel(b)}</FinanceTable.Td>
                    <FinanceTable.Td align="right" className="font-medium tabular-nums">
                      {formatTotals(b.totalAmount, b.totalAmountUsd)}
                    </FinanceTable.Td>
                    <FinanceTable.Td align="center">
                      {t('form.itemCount', { count: b.totalRequests })}
                    </FinanceTable.Td>
                    <FinanceTable.Td align="center">
                      <Link
                        to={reportHref(b.firstId)}
                        className="text-sm text-finance-primary hover:underline"
                      >
                        {t('settlement.report')}
                      </Link>
                    </FinanceTable.Td>
                  </FinanceTable.Row>
                ))}
              </FinanceTable.Body>
            </FinanceTable>
          </div>

          <div className="space-y-2 sm:hidden">
            <label className="finance-panel flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-finance-body">
              <Checkbox
                checked={allBatchesSelected}
                indeterminate={someBatchesSelected}
                onChange={toggleAllBatches}
              />
              {t('settlement.selectAll')}
            </label>
            {batches.map((b) => (
              <div
                key={b.batchId}
                className={cn(
                  'finance-panel flex items-start gap-3 rounded-lg p-3',
                  selectedBatchIds.has(b.batchId) && 'bg-finance-primary-surface'
                )}
              >
                <Checkbox
                  checked={selectedBatchIds.has(b.batchId)}
                  onChange={() => toggleBatch(b.batchId)}
                  aria-label={payeeLabel(b)}
                  className="mt-0.5"
                />
                <Link to={reportHref(b.firstId)} className="min-w-0 flex-1">
                  <div className="mb-1 flex items-start justify-between gap-2">
                    <span className="min-w-0 break-words text-sm font-medium text-finance-text">
                      {payeeLabel(b)}
                      {b.isCorporateCard && <CorporateCardBadge />}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-finance-muted">
                      {b.date}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-3 text-sm">
                    <span className="text-finance-muted">
                      {committeeLabel(b)} · {t('form.itemCount', { count: b.totalRequests })}
                    </span>
                    <span className="shrink-0 font-medium tabular-nums text-finance-primary">
                      {formatTotals(b.totalAmount, b.totalAmountUsd)}
                    </span>
                  </div>
                </Link>
              </div>
            ))}
          </div>

          <InfiniteScrollSentinel
            hasNextPage={hasNextPage}
            isFetchingNextPage={isFetchingNextPage}
            fetchNextPage={fetchNextPage}
            failed={isFetchNextPageError}
          />
        </>
      )}

      {selectedBatchIds.size > 0 && (
        <div className="sm:hidden">
          <DecisionBar>
            <Button variant="primary" shape="pill" onClick={() => setExportDialogOpen(true)}>
              {`${t('common.exportCsv')} (${selectedBatchIds.size})`}
            </Button>
          </DecisionBar>
          <DecisionBarSpacer />
        </div>
      )}

      <CsvExportDialog
        open={exportDialogOpen}
        onClose={() => setExportDialogOpen(false)}
        defaultColumns={DEFAULT_SETTLEMENT_CSV_COLUMNS}
        optionalColumns={OPTIONAL_SETTLEMENT_CSV_COLUMNS}
        getColumnLabel={(key) => getSettlementCsvColumnLabel(key as SettlementCsvColumnKey)}
        onExport={handleExportSettlements}
        isExporting={isExporting}
      />
    </Layout>
  )
}
