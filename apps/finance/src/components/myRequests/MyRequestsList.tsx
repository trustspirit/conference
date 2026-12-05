import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Dialog, Skeleton, useToast } from 'trust-ui-react'
import { useProject } from '../../contexts/ProjectContext'
import { useAuth } from '../../contexts/AuthContext'
import { formatFirestoreTime, requestPurpose } from '../../lib/utils'
import { formatTotals } from '../../lib/currency'
import { isProjectClosed } from '../../lib/projectClosed'
import {
  useInfiniteMyRequests,
  useCancelRequest,
  useOwnResubmission
} from '../../hooks/queries/useRequests'
import type { PaymentRequest, RequestStatus } from '../../types'
import StatusBadge from '../StatusBadge'
import { ChevronDownIcon } from '../Icons'
import EmptyState from '../EmptyState'
import InfiniteScrollSentinel from '../InfiniteScrollSentinel'
import LoadErrorBanner from '../LoadErrorBanner'
import FinanceTable from '../table/FinanceTable'
import { TableSkeleton } from '../skeletons'
import StatusFilter from '../requestDetail/StatusFilter'

type MyFilter = 'all' | 'pending' | 'reviewed' | 'approved' | 'rejected' | 'settled'

const FILTERS: MyFilter[] = ['all', 'pending', 'reviewed', 'approved', 'settled', 'rejected']
const CLOSED_STATUSES: RequestStatus[] = ['cancelled', 'rejected', 'force_rejected']

/**
 * Resubmit entry for a closed request. The list only sees loaded pages, so it asks
 * once per closed row whether a resubmission already exists and links to it instead
 * of inviting a duplicate.
 */
function ResubmitAction({ requestId, uid }: { requestId: string; uid: string | undefined }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { data: resubmissionId, isLoading } = useOwnResubmission(requestId, uid)
  if (isLoading)
    return (
      <Skeleton width={72} height="var(--tui-control-sm)" shape="rect" className="inline-block" />
    )
  if (resubmissionId)
    return (
      <Link
        to={`/request/${resubmissionId}`}
        className="text-xs font-medium text-finance-primary underline underline-offset-2"
      >
        {t('approval.viewResubmission')}
      </Link>
    )
  return (
    <Button variant="outline" size="sm" onClick={() => navigate(`/request/resubmit/${requestId}`)}>
      {t('approval.resubmit')}
    </Button>
  )
}

function RowAction({
  request,
  uid,
  cancelDisabled,
  onCancel
}: {
  request: PaymentRequest
  uid: string | undefined
  cancelDisabled: boolean
  onCancel: (requestId: string) => void
}) {
  const { t } = useTranslation()
  if (request.status === 'pending')
    return (
      <Button
        variant="outline"
        size="sm"
        className="finance-danger-outline"
        disabled={cancelDisabled}
        onClick={() => onCancel(request.id)}
      >
        {t('approval.cancelRequest')}
      </Button>
    )
  if (CLOSED_STATUSES.includes(request.status))
    return <ResubmitAction requestId={request.id} uid={uid} />
  return null
}

function budgetCodes(req: PaymentRequest): string {
  return [...new Set(req.items.map((i) => i.budgetCode))].join(', ')
}

function CreatedAt({ value }: { value: unknown }) {
  const time = formatFirestoreTime(value)
  if (!time) return null
  return <span className="ml-1.5 text-xs font-normal text-finance-muted">{time}</span>
}

export default function MyRequestsList() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { user } = useAuth()
  const { currentProject } = useProject()
  const [searchParams, setSearchParams] = useSearchParams()
  const filter = (searchParams.get('status') as MyFilter | null) ?? 'all'
  const setFilter = (next: MyFilter) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'all') params.delete('status')
    else params.set('status', next)
    setSearchParams(params, { replace: true })
  }

  const firestoreStatus: RequestStatus | RequestStatus[] | undefined =
    filter === 'all'
      ? undefined
      : filter === 'rejected'
        ? ['rejected', 'force_rejected', 'cancelled']
        : filter

  const {
    data,
    isLoading: loading,
    isFetching,
    error,
    isFetchNextPageError,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage
  } = useInfiniteMyRequests(currentProject?.id, user?.uid, firestoreStatus)
  const cancelMutation = useCancelRequest()
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null)

  const allRequests = data?.pages.flatMap((p) => p.items) ?? []
  // Originals replaced by a loaded resubmission are hidden; ResubmitAction covers the rest.
  const resubmittedIds = new Set(
    allRequests.filter((r) => r.originalRequestId).map((r) => r.originalRequestId!)
  )
  const requests = allRequests.filter((r) => !resubmittedIds.has(r.id))
  const refetching = isFetching && !isFetchingNextPage
  const projectClosed = isProjectClosed(currentProject)

  const confirmCancel = () => {
    if (!cancelTargetId || !currentProject) return
    const requestId = cancelTargetId
    setCancelTargetId(null)
    cancelMutation.mutate(
      { requestId, projectId: currentProject.id },
      {
        onSuccess: () => toast({ variant: 'success', message: t('approval.cancelSuccess') }),
        onError: () => toast({ variant: 'danger', message: t('approval.cancelFailed') })
      }
    )
  }

  const rowAction = (req: PaymentRequest) =>
    projectClosed ? null : (
      <RowAction
        request={req}
        uid={user?.uid}
        cancelDisabled={cancelMutation.isPending}
        onCancel={setCancelTargetId}
      />
    )

  return (
    <>
      <StatusFilter
        className="mb-6"
        label={t('status.label')}
        value={filter}
        onChange={setFilter}
        options={FILTERS.map((f) => ({ value: f, label: t(`status.${f}`, f) }))}
      />

      {loading ? (
        <TableSkeleton rows={6} columns={6} />
      ) : error && !data ? (
        <LoadErrorBanner onRetry={() => refetch()} retrying={isFetching} />
      ) : requests.length === 0 && !hasNextPage ? (
        <EmptyState
          title={t('myRequests.noRequests')}
          description={t('myRequests.noRequestsHint')}
        />
      ) : (
        <>
          <div className="hidden lg:block">
            <FinanceTable variant="plain" wrapperClassName="border-y border-finance-border">
              <FinanceTable.Head>
                <tr>
                  <FinanceTable.Th>{t('field.date')}</FinanceTable.Th>
                  <FinanceTable.Th>{t('home.purpose')}</FinanceTable.Th>
                  <FinanceTable.Th align="right">{t('field.totalAmount')}</FinanceTable.Th>
                  <FinanceTable.Th align="center">{t('status.label')}</FinanceTable.Th>
                  <FinanceTable.Th align="center">
                    <span className="sr-only">{t('common.actions')}</span>
                  </FinanceTable.Th>
                  <FinanceTable.Th>
                    <span className="sr-only">{t('common.more')}</span>
                  </FinanceTable.Th>
                </tr>
              </FinanceTable.Head>
              <FinanceTable.Body className={`transition-opacity ${refetching ? 'opacity-40' : ''}`}>
                {requests.map((req) => (
                  <FinanceTable.Row key={req.id}>
                    <FinanceTable.Td className="whitespace-nowrap tabular-nums">
                      {req.date}
                    </FinanceTable.Td>
                    <FinanceTable.Td className="max-w-0 w-full">
                      <Link
                        to={`/request/${req.id}`}
                        className="block truncate font-medium text-finance-text hover:underline"
                      >
                        {requestPurpose(req)}
                      </Link>
                      <span className="block truncate text-xs text-finance-muted">
                        {t(`committee.${req.committee}Short`)} · {budgetCodes(req)}
                      </span>
                    </FinanceTable.Td>
                    <FinanceTable.Td align="right" className="whitespace-nowrap tabular-nums">
                      {formatTotals(req.totalAmount, req.totalAmountUsd || 0)}
                    </FinanceTable.Td>
                    <FinanceTable.Td align="center">
                      <StatusBadge status={req.status} />
                    </FinanceTable.Td>
                    <FinanceTable.Td align="center">{rowAction(req)}</FinanceTable.Td>
                    <FinanceTable.Td>
                      <Link
                        to={`/request/${req.id}`}
                        tabIndex={-1}
                        aria-hidden="true"
                        className="flex text-finance-muted hover:text-finance-primary"
                      >
                        <ChevronDownIcon className="h-4 w-4 -rotate-90" />
                      </Link>
                    </FinanceTable.Td>
                  </FinanceTable.Row>
                ))}
              </FinanceTable.Body>
            </FinanceTable>
          </div>

          <ul
            className={`space-y-3 transition-opacity lg:hidden ${refetching ? 'opacity-40' : ''}`}
          >
            {requests.map((req) => {
              const action = rowAction(req)
              return (
                <li key={req.id} className="finance-panel rounded-lg">
                  <Link to={`/request/${req.id}`} className="block p-4">
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <span className="text-sm font-medium text-finance-primary">
                        {req.date}
                        <CreatedAt value={req.createdAt} />
                      </span>
                      <StatusBadge status={req.status} />
                    </div>
                    <div className="truncate text-sm font-medium text-finance-text">
                      {requestPurpose(req)}
                    </div>
                    <div className="mb-1 text-sm text-finance-muted">
                      {t(`committee.${req.committee}Short`)}
                    </div>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-finance-muted">
                        {t('form.itemCount', { count: req.items.length })}
                      </span>
                      <span className="font-medium tabular-nums">
                        {formatTotals(req.totalAmount, req.totalAmountUsd || 0)}
                      </span>
                    </div>
                  </Link>
                  {action && (req.status === 'pending' || CLOSED_STATUSES.includes(req.status)) && (
                    <div className="flex justify-end border-t border-finance-border-soft px-4 py-2">
                      {action}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>

          <InfiniteScrollSentinel
            hasNextPage={hasNextPage}
            isFetchingNextPage={isFetchingNextPage}
            fetchNextPage={fetchNextPage}
            failed={isFetchNextPageError}
          />
        </>
      )}

      <Dialog open={!!cancelTargetId} onClose={() => setCancelTargetId(null)} size="sm">
        <Dialog.Title onClose={() => setCancelTargetId(null)}>
          {t('approval.cancelRequest')}
        </Dialog.Title>
        <Dialog.Content>
          <p>{t('approval.cancelConfirm')}</p>
        </Dialog.Content>
        <Dialog.Actions>
          <Button variant="outline" onClick={() => setCancelTargetId(null)}>
            {t('common.goBack')}
          </Button>
          <Button variant="danger" onClick={confirmCancel}>
            {t('approval.cancelRequest')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </>
  )
}
