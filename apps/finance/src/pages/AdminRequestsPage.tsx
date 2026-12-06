import { useMemo, useCallback, useState } from 'react'
import { CheckIcon } from '../components/Icons'
import { Link, useSearchParams } from 'react-router-dom'
import { useProject } from '../contexts/ProjectContext'
import { useProjectRole } from '../hooks/useProjectRole'
import type { Committee, RequestStatus, PaymentRequest } from '../types'
import { requestPurpose } from '../lib/utils'
import CreatedAtTime from '../components/CreatedAtTime'
import CommitteeFilter from '../components/CommitteeFilter'
import Layout from '../components/Layout'
import StatusBadge from '../components/StatusBadge'
import InfiniteScrollSentinel from '../components/InfiniteScrollSentinel'
import Tooltip from '../components/Tooltip'
import FinanceTable from '../components/table/FinanceTable'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Checkbox, Select, useToast } from 'trust-ui-react'
import {
  approvalUsdRate,
  isDirectorRole,
  canSeeCommitteeRequests,
  exceedsApprovalThreshold,
  DEFAULT_APPROVAL_THRESHOLD
} from '../lib/roles'
import { directorRequiredShortText } from '../components/requestDetail/requestPermissions'
import { useAllRequests, useInfiniteRequests, fetchAllRequests } from '../hooks/queries/useRequests'
import {
  exportRequestsCsv,
  exportRequestsByBudgetCodeCsv,
  DEFAULT_CSV_COLUMNS,
  OPTIONAL_CSV_COLUMNS,
  getCsvColumnLabel,
  type CsvColumnKey
} from '../lib/csvExport'
import CsvExportDialog from '../components/CsvExportDialog'
import { formatRequestTotal } from '../lib/currency'
import { sortWithinRuns } from '../lib/sortWithinRuns'
import {
  compareRequests,
  createdAtMs,
  type RequestSortKey as SortKey,
  type SortDir
} from '../lib/requestSort'
import EmptyState from '../components/EmptyState'
import LoadErrorBanner from '../components/LoadErrorBanner'
import { BadgeSkeleton, TableSkeleton, TextSkeleton } from '../components/skeletons'
import StatusFilter from '../components/requestDetail/StatusFilter'
import StageDoneNotice from '../components/requestDetail/StageDoneNotice'
import { useDecider } from '../hooks/useDecider'
import { canDecide, stageOf } from '../lib/decisionQueue'
import SelectAllBar from '../components/SelectAllBar'
import { can } from '../lib/permissions'
import { cn } from '../lib/cn'

const FILTERS = ['all', 'pending', 'reviewed', 'approved', 'settled', 'rejected'] as const

function SortIcon({
  columnKey,
  sortKey,
  sortDir
}: {
  columnKey: SortKey
  sortKey: SortKey
  sortDir: SortDir
}) {
  if (sortKey !== columnKey) return null
  return (
    <svg
      className="ml-1 inline-block h-3 w-3 text-finance-primary"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      {sortDir === 'asc' ? <path d="M6 3l4 6H2l4-6z" /> : <path d="M6 9L2 3h8l-4 6z" />}
    </svg>
  )
}

export default function AdminRequestsPage() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { currentProject } = useProject()
  const role = useProjectRole() ?? 'user'

  // Filters + sort live in the URL so back/forward and shared links restore the view.
  const [searchParams, setSearchParams] = useSearchParams()
  const filter = (searchParams.get('status') as RequestStatus | 'all' | null) ?? 'all'
  const committeeFilter = (searchParams.get('committee') as Committee | 'all' | null) ?? 'all'
  const sortKey = (searchParams.get('sort') as SortKey | null) ?? 'date'
  const sortDir = (searchParams.get('dir') as SortDir | null) ?? 'desc'

  const updateParam = useCallback(
    (key: string, value: string, defaultValue: string) => {
      const next = new URLSearchParams(searchParams)
      if (value === defaultValue) next.delete(key)
      else next.set(key, value)
      setSearchParams(next, { replace: true })
    },
    [searchParams, setSearchParams]
  )
  const query = searchParams.toString()
  const listPath = `/admin/requests${query ? `?${query}` : ''}`
  const setFilter = (v: RequestStatus | 'all') => updateParam('status', v, 'all')
  const setCommitteeFilter = (v: Committee | 'all') => updateParam('committee', v, 'all')
  const corporateCardOnly = searchParams.get('type') === 'corporate_card'
  const setCorporateCardOnly = (v: boolean) => updateParam('type', v ? 'corporate_card' : '', '')
  const setMyTurnOnly = (v: boolean) => updateParam('mine', v ? '1' : '', '')
  // One navigation for both: two setSearchParams calls in a handler clobber each other.
  const setSort = useCallback(
    (key: SortKey, dir: SortDir) => {
      const next = new URLSearchParams(searchParams)
      if (key === 'date') next.delete('sort')
      else next.set('sort', key)
      if (dir === 'desc') next.delete('dir')
      else next.set('dir', dir)
      setSearchParams(next, { replace: true })
    },
    [searchParams, setSearchParams]
  )

  const firestoreStatus: RequestStatus | RequestStatus[] | undefined =
    filter === 'all' ? undefined : filter === 'rejected' ? ['rejected', 'force_rejected'] : filter
  const sortParam = useMemo(() => ({ field: sortKey, dir: sortDir }), [sortKey, sortDir])

  const firestoreCommittee = committeeFilter === 'all' ? undefined : committeeFilter

  const decider = useDecider()
  const canFilterMyTurn =
    !!decider && (can(role, 'request.review') || can(role, 'request.finalApprove'))
  const myTurnOnly = canFilterMyTurn && searchParams.get('mine') === '1'
  // The corporate card filter pins the order to newest first (see useInfiniteRequests).
  const effectiveSortKey: SortKey = corporateCardOnly ? 'date' : sortKey
  const effectiveSortDir: SortDir = corporateCardOnly ? 'desc' : sortDir
  // Workflow and KRW-equivalent orders and the 내 차례 filter can't be paged in Firestore,
  // so those views load everything once and sort client-side.
  const fullFetch =
    myTurnOnly || effectiveSortKey === 'status' || effectiveSortKey === 'totalAmount'

  const paged = useInfiniteRequests(
    currentProject?.id,
    firestoreStatus,
    sortParam,
    firestoreCommittee,
    corporateCardOnly,
    !fullFetch
  )
  // Only open requests can be anyone's turn.
  const fullStatus: typeof firestoreStatus =
    myTurnOnly && !firestoreStatus ? ['pending', 'reviewed'] : firestoreStatus
  const full = useAllRequests(currentProject?.id, fullStatus, firestoreCommittee, fullFetch)
  const { data, error, refetch, isLoading, isFetching } = fullFetch ? full : paged
  const { isFetchNextPageError, isFetchingNextPage, fetchNextPage } = paged
  const hasNextPage = !fullFetch && paged.hasNextPage

  const [isExporting, setIsExporting] = useState(false)
  const [exportDialogOpen, setExportDialogOpen] = useState(false)
  const [exportMode, setExportMode] = useState<'byRequest' | 'byBudgetCode'>('byRequest')
  const [pickedIds, setPickedIds] = useState<Set<string>>(new Set())
  // While everything is selected, rows loaded by infinite scroll join the selection too.
  const [selectAll, setSelectAll] = useState(false)

  const allRequests = useMemo(
    () => (fullFetch ? full.data : paged.data?.pages.flatMap((p) => p.items)) ?? [],
    [fullFetch, full.data, paged.data]
  )

  const threshold = currentProject?.directorApprovalThreshold ?? DEFAULT_APPROVAL_THRESHOLD
  const usdRate = approvalUsdRate(currentProject)

  // Originals replaced by a loaded, non-cancelled resubmission are hidden.
  const resubmittedIds = useMemo(
    () =>
      new Set(
        allRequests
          .filter((r) => r.originalRequestId && r.status !== 'cancelled')
          .map((r) => r.originalRequestId!)
      ),
    [allRequests]
  )

  const accessible = useMemo(() => {
    const filtered = allRequests.filter(
      (r) =>
        canSeeCommitteeRequests(role, r.committee) &&
        (filter !== 'all' || r.status !== 'cancelled') &&
        !resubmittedIds.has(r.id)
    )
    if (fullFetch) {
      // Same rule as the 내 차례 badge and the home 처리할 일 counts.
      const isMyTurn = (r: PaymentRequest) => {
        const stage = stageOf(r.status)
        return !!decider && !!stage && canDecide(stage, r, decider)
      }
      return filtered
        .filter((r) => (!corporateCardOnly || r.isCorporateCard) && (!myTurnOnly || isMyTurn(r)))
        .sort(compareRequests(effectiveSortKey, effectiveSortDir, usdRate))
    }
    // Firestore orders by the primary key; ties fall back to createdAt.
    return sortWithinRuns(
      filtered,
      (r) => String((r as unknown as Record<string, unknown>)[sortKey] ?? ''),
      (a, b) =>
        sortDir === 'desc'
          ? createdAtMs(b.createdAt) - createdAtMs(a.createdAt)
          : createdAtMs(a.createdAt) - createdAtMs(b.createdAt)
    )
  }, [
    allRequests,
    filter,
    role,
    sortKey,
    sortDir,
    resubmittedIds,
    fullFetch,
    decider,
    corporateCardOnly,
    myTurnOnly,
    effectiveSortKey,
    effectiveSortDir,
    usdRate
  ])

  const selectedIds = useMemo(
    () => (selectAll ? new Set(accessible.map((r) => r.id)) : pickedIds),
    [selectAll, accessible, pickedIds]
  )

  const handleExportCsv = useCallback(
    async (selectedOptionals: Set<string>) => {
      if (!currentProject?.id || isExporting) return
      setIsExporting(true)
      try {
        let toExport: PaymentRequest[]
        if (selectedIds.size > 0) {
          toExport = accessible.filter((r) => selectedIds.has(r.id))
        } else {
          const all = await fetchAllRequests(currentProject.id, firestoreCommittee)
          toExport = all.filter(
            (r) =>
              canSeeCommitteeRequests(role, r.committee) &&
              r.status !== 'cancelled' &&
              (!corporateCardOnly || r.isCorporateCard)
          )
        }
        const columns = [...DEFAULT_CSV_COLUMNS, ...(selectedOptionals as Set<CsvColumnKey>)]
        if (exportMode === 'byBudgetCode') {
          exportRequestsByBudgetCodeCsv(toExport, columns)
        } else {
          exportRequestsCsv(toExport, columns)
        }
        setExportDialogOpen(false)
      } catch {
        toast({ variant: 'danger', message: t('common.loadError') })
      } finally {
        setIsExporting(false)
      }
    },
    [
      currentProject?.id,
      role,
      firestoreCommittee,
      corporateCardOnly,
      exportMode,
      selectedIds,
      accessible,
      isExporting,
      toast,
      t
    ]
  )

  const allSelected = accessible.length > 0 && accessible.every((r) => selectedIds.has(r.id))

  const clearSelection = () => {
    setSelectAll(false)
    setPickedIds(new Set())
  }

  const toggleAll = () => {
    if (allSelected) clearSelection()
    else setSelectAll(true)
  }

  const toggleOne = (id: string) => {
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setPickedIds(next)
    setSelectAll(accessible.length > 0 && accessible.every((r) => next.has(r.id)))
  }

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSort(key, sortDir === 'asc' ? 'desc' : 'asc')
    } else {
      setSort(key, key === 'date' ? 'desc' : 'asc')
    }
  }

  const showCommitteeFilter =
    canSeeCommitteeRequests(role, 'operations') && canSeeCommitteeRequests(role, 'preparation')

  const renderRemarks = (req: (typeof allRequests)[0]) => {
    const parts: React.ReactNode[] = []

    // Same rule as the home 처리할 일 counts, so the two are easy to reconcile.
    const stage = stageOf(req.status)
    if (decider && stage && canDecide(stage, req, decider)) {
      parts.push(
        <Badge key="your-turn" variant="subtle" color="success" size="sm">
          {t('approval.yourTurn')}
        </Badge>
      )
    }

    if (req.isCorporateCard) {
      parts.push(
        <Badge key="corp-card" variant="subtle" color="primary" size="sm">
          {t('form.requestTypeCorporateCardShort')}
        </Badge>
      )
    }

    if (req.originalRequestId) {
      parts.push(
        <span key="resub-group" className="inline-flex items-center gap-1">
          <Badge variant="subtle" color="warning" size="sm">
            {t('approval.resubmitted')}
          </Badge>
          <Link
            to={`/request/${req.originalRequestId}`}
            className="text-[11px] text-finance-primary hover:underline"
          >
            {t('approval.viewOriginal')}
          </Link>
        </span>
      )
    }

    if (
      req.reviewedBy &&
      (req.status === 'reviewed' || req.status === 'approved' || req.status === 'settled') &&
      !(req.approvedBy && req.reviewedBy.uid === req.approvedBy.uid)
    ) {
      parts.push(
        <Tooltip
          key="reviewed"
          text={`${t('approval.reviewedBy')}: ${req.reviewedBy.name}`}
          maxWidth="160px"
        />
      )
    }
    if (req.approvedBy && (req.status === 'approved' || req.status === 'settled')) {
      parts.push(
        <Tooltip
          key="approved"
          text={`${t('field.approvedBy')}: ${req.approvedBy.name}`}
          maxWidth="160px"
        />
      )
    }
    if (req.rejectedBy && req.status === 'rejected' && req.rejectionReason) {
      parts.push(
        <Tooltip
          key="rejected"
          text={`${req.rejectedBy.name}: ${req.rejectionReason}`}
          maxWidth="160px"
          className="text-finance-danger"
        />
      )
    }
    if (req.status === 'force_rejected' && req.rejectionReason) {
      parts.push(
        <Tooltip
          key="force"
          text={
            req.rejectedBy ? `${req.rejectedBy.name}: ${req.rejectionReason}` : req.rejectionReason
          }
          maxWidth="160px"
          className="text-finance-danger"
        />
      )
    }
    if (
      (req.status === 'reviewed' || req.status === 'pending') &&
      exceedsApprovalThreshold(req.totalAmount, threshold, req.totalAmountUsd, usdRate)
    ) {
      parts.push(
        <Tooltip
          key="director"
          text={directorRequiredShortText(
            t,
            req,
            threshold,
            usdRate,
            isDirectorRole(currentProject?.memberRoles?.[req.requestedBy.uid])
          )}
          maxWidth="160px"
          className="text-finance-warning"
        />
      )
    }

    return parts.length > 0 ? (
      <div className="flex flex-wrap items-center gap-1">{parts}</div>
    ) : null
  }

  const sortOptions = [
    { value: 'date-desc', label: `${t('field.date')} \u2193` },
    { value: 'date-asc', label: `${t('field.date')} \u2191` },
    { value: 'payee-asc', label: `${t('field.payee')} \u2191` },
    { value: 'payee-desc', label: `${t('field.payee')} \u2193` },
    { value: 'totalAmount-desc', label: `${t('field.totalAmount')} \u2193` },
    { value: 'totalAmount-asc', label: `${t('field.totalAmount')} \u2191` },
    { value: 'status-asc', label: `${t('status.label')} \u2191` },
    { value: 'status-desc', label: `${t('status.label')} \u2193` }
  ]
  const refetching = isFetching && !isFetchingNextPage

  return (
    <Layout>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="finance-page-title">{t('nav.adminRequests')}</h1>
        <Button variant="outline" size="sm" onClick={() => setExportDialogOpen(true)}>
          {selectedIds.size > 0
            ? `${t('common.exportCsv')} (${selectedIds.size})`
            : t('common.exportCsv')}
        </Button>
      </div>

      <StageDoneNotice className="mb-4" />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {showCommitteeFilter && (
          <CommitteeFilter
            value={committeeFilter}
            onChange={(c) => {
              setCommitteeFilter(c)
              clearSelection()
            }}
          />
        )}
        <Button
          variant={corporateCardOnly ? 'primary' : 'outline'}
          size="sm"
          aria-pressed={corporateCardOnly}
          startIcon={corporateCardOnly ? <CheckIcon className="h-3.5 w-3.5" /> : undefined}
          onClick={() => {
            setCorporateCardOnly(!corporateCardOnly)
            clearSelection()
          }}
        >
          {t('filter.corporateCardOnly')}
        </Button>
        {canFilterMyTurn && (
          <Button
            variant={myTurnOnly ? 'primary' : 'outline'}
            size="sm"
            aria-pressed={myTurnOnly}
            startIcon={myTurnOnly ? <CheckIcon className="h-3.5 w-3.5" /> : undefined}
            onClick={() => {
              setMyTurnOnly(!myTurnOnly)
              clearSelection()
            }}
          >
            {t('filter.myTurnOnly')}
          </Button>
        )}
      </div>

      <div className="mb-6 grid grid-cols-2 gap-2 sm:block">
        <StatusFilter
          label={t('status.label')}
          value={filter}
          onChange={(f) => {
            setFilter(f)
            clearSelection()
          }}
          options={FILTERS.map((f) => ({ value: f, label: t(`status.${f}`, f) }))}
        />
        {!corporateCardOnly && (
          <div className="lg:hidden">
            <Select
              size="sm"
              fullWidth
              aria-label={t('filter.sort')}
              options={sortOptions}
              value={`${sortKey}-${sortDir}`}
              onChange={(v) => {
                const [k, d] = (v as string).split('-') as [SortKey, SortDir]
                setSort(k, d)
              }}
            />
          </div>
        )}
      </div>

      {corporateCardOnly && (
        <p className="mb-3 text-xs text-finance-muted">{t('filter.sortLockedByCorporateCard')}</p>
      )}

      {isLoading ? (
        <TableSkeleton
          rows={8}
          from="lg"
          wrapperClassName="[&_td]:whitespace-nowrap [&_th]:whitespace-nowrap"
          columns={[
            { label: '', className: 'w-10' },
            t('field.date'),
            t('field.payee'),
            t('field.committee'),
            { label: t('field.totalAmount'), align: 'right' },
            { label: t('status.label'), align: 'center' },
            t('field.remarks')
          ]}
          cells={[
            <TextSkeleton key="check" w={1} />,
            <TextSkeleton key="date" w={5} />,
            <TextSkeleton key="payee" w={3} />,
            <TextSkeleton key="committee" w={2} />,
            <TextSkeleton key="amount" w={5} />,
            <BadgeSkeleton key="status" />,
            null
          ]}
          card={
            <div className="finance-panel flex items-start gap-3 rounded-lg p-4">
              <TextSkeleton w={1} className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <TextSkeleton w={3} className="font-medium" />
                  <BadgeSkeleton />
                </div>
                <div className="mb-1 text-sm">
                  <TextSkeleton w={10} />
                </div>
                <div className="mb-1 flex items-start justify-between gap-3 text-sm">
                  <TextSkeleton w={5} />
                  <TextSkeleton w={2} />
                </div>
                <div className="text-right font-semibold">
                  <TextSkeleton w={5} />
                </div>
              </div>
            </div>
          }
        />
      ) : error && !data ? (
        <LoadErrorBanner onRetry={() => refetch()} retrying={isFetching} />
      ) : accessible.length === 0 && !hasNextPage ? (
        <EmptyState title={t('common.noData')} />
      ) : (
        <>
          <div className="hidden lg:block [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
            <FinanceTable>
              <FinanceTable.Head>
                <tr>
                  <FinanceTable.Th className="w-10">
                    <Checkbox
                      aria-label={t('filter.selectAll')}
                      checked={allSelected}
                      onChange={toggleAll}
                    />
                  </FinanceTable.Th>
                  {(
                    [
                      { key: 'date' as SortKey, label: t('field.date'), align: 'left' },
                      { key: 'payee' as SortKey, label: t('field.payee'), align: 'left' },
                      { key: null, label: t('field.committee'), align: 'left' },
                      {
                        key: 'totalAmount' as SortKey,
                        label: t('field.totalAmount'),
                        align: 'right'
                      },
                      {
                        key: 'status' as SortKey,
                        label: t('status.label'),
                        align: 'center'
                      },
                      { key: null, label: t('field.remarks'), align: 'left' }
                    ] as const
                  ).map((col, i) => (
                    <FinanceTable.Th
                      key={i}
                      align={col.align}
                      className={cn(
                        'select-none',
                        col.key && !corporateCardOnly
                          ? `finance-table-th-sortable ${sortKey === col.key ? 'finance-table-th-active' : ''}`
                          : ''
                      )}
                      onClick={
                        col.key && !corporateCardOnly ? () => handleSort(col.key!) : undefined
                      }
                    >
                      {col.label}
                      {col.key && !corporateCardOnly && (
                        <SortIcon columnKey={col.key} sortKey={sortKey} sortDir={sortDir} />
                      )}
                    </FinanceTable.Th>
                  ))}
                </tr>
              </FinanceTable.Head>
              <FinanceTable.Body className={cn('transition-opacity', refetching && 'opacity-40')}>
                {accessible.map((req) => (
                  <FinanceTable.Row key={req.id}>
                    <FinanceTable.Td>
                      <Checkbox
                        checked={selectedIds.has(req.id)}
                        onChange={() => toggleOne(req.id)}
                        aria-label={req.payee}
                      />
                    </FinanceTable.Td>
                    <FinanceTable.Td>
                      <Link
                        to={`/request/${req.id}`}
                        state={{ from: listPath }}
                        className="text-finance-primary hover:underline"
                      >
                        {req.date}
                      </Link>
                      <CreatedAtTime value={req.createdAt} />
                    </FinanceTable.Td>
                    <FinanceTable.Td>{req.payee}</FinanceTable.Td>
                    <FinanceTable.Td>{t(`committee.${req.committee}Short`)}</FinanceTable.Td>
                    <FinanceTable.Td align="right">{formatRequestTotal(req)}</FinanceTable.Td>
                    <FinanceTable.Td align="center">
                      <StatusBadge status={req.status} />
                    </FinanceTable.Td>
                    <FinanceTable.Td className="text-xs text-finance-muted">
                      {renderRemarks(req)}
                    </FinanceTable.Td>
                  </FinanceTable.Row>
                ))}
              </FinanceTable.Body>
            </FinanceTable>
          </div>

          <div className="lg:hidden">
            <div className="mb-2">
              <SelectAllBar
                inset="p-4"
                checked={allSelected}
                indeterminate={selectedIds.size > 0 && !allSelected}
                onChange={toggleAll}
                label={t('filter.selectAllLoaded', { count: accessible.length })}
              />
            </div>
            <div className={cn('space-y-3 transition-opacity', refetching && 'opacity-40')}>
              {accessible.map((req) => {
                const remarks = renderRemarks(req)
                return (
                  <div key={req.id} className="finance-panel flex items-start gap-3 rounded-lg p-4">
                    <Checkbox
                      checked={selectedIds.has(req.id)}
                      onChange={() => toggleOne(req.id)}
                      className="mt-0.5"
                      aria-label={req.payee}
                    />
                    <div className="flex-1 min-w-0">
                      <Link to={`/request/${req.id}`} state={{ from: listPath }} className="block">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <span className="min-w-0 break-words font-medium text-finance-text">
                            {req.payee}
                          </span>
                          <StatusBadge status={req.status} />
                        </div>
                        <div className="mb-1 truncate text-sm text-finance-text">
                          {requestPurpose(req)}
                        </div>
                        <div className="flex items-start justify-between gap-3 text-sm text-finance-muted mb-1">
                          <span className="min-w-0">
                            {req.date}
                            <CreatedAtTime value={req.createdAt} />
                          </span>
                          <span className="shrink-0">{t(`committee.${req.committee}Short`)}</span>
                        </div>
                        <div className="text-right font-semibold text-finance-text">
                          {formatRequestTotal(req)}
                        </div>
                      </Link>
                      {remarks && (
                        <div className="mt-2 pt-2 border-t border-finance-border-soft text-xs text-finance-muted">
                          {remarks}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {!fullFetch && (
            <InfiniteScrollSentinel
              hasNextPage={hasNextPage}
              isFetchingNextPage={isFetchingNextPage}
              fetchNextPage={fetchNextPage}
              failed={isFetchNextPageError}
            />
          )}
        </>
      )}

      <CsvExportDialog
        open={exportDialogOpen}
        onClose={() => setExportDialogOpen(false)}
        defaultColumns={DEFAULT_CSV_COLUMNS}
        optionalColumns={OPTIONAL_CSV_COLUMNS}
        getColumnLabel={(key) => getCsvColumnLabel(key as CsvColumnKey)}
        onExport={handleExportCsv}
        isExporting={isExporting}
        exportMode={exportMode}
        onExportModeChange={setExportMode}
      />
    </Layout>
  )
}
