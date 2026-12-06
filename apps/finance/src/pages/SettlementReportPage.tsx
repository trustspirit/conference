import { useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useToast } from 'trust-ui-react'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { effectiveSystemRole, useProjectRole } from '../hooks/useProjectRole'
import { formatFirestoreDate } from '../lib/utils'
import { exportBatchSettlementPdf, openPrintWindow } from '../lib/pdfExport'
import { batchCurrency } from '../lib/settlementBuilder'
import {
  needsIndividualForms as needsSeparateForms,
  reportTotals,
  uniquePayees
} from '../lib/settlementReportModel'
import {
  useSettlement,
  useSettlementBatch,
  useRequestsByIds,
  useUsersByUids,
  useRevertSettlementBatch
} from '../hooks/queries/useSettlements'
import { useUser } from '../hooks/queries/useUsers'
import { DEFAULT_PER_KM_RATE } from '../components/ItemRow'
import { isStaff, settlementCommitteeScope } from '../lib/roles'
import { isProjectClosed } from '../lib/projectClosed'
import { SettlementRevertBlockedError } from '../lib/settlementRevert'
import type { Committee, PaymentRequest } from '../types'
import { useReceiptSizeToggle } from '../hooks/useReceiptSizeToggle'
import Layout from '../components/Layout'
import LoadErrorBanner from '../components/LoadErrorBanner'
import EmptyState from '../components/EmptyState'
import InfoGrid from '../components/InfoGrid'
import ReceiptGallery from '../components/ReceiptGallery'
import { DetailSkeleton } from '../components/skeletons'
import ReportToolbar from '../components/settlement/report/ReportToolbar'
import BudgetCodeSummaryTable from '../components/settlement/report/BudgetCodeSummaryTable'
import PayeeSummaryTable from '../components/settlement/report/PayeeSummaryTable'
import IndividualRequestForm from '../components/settlement/report/IndividualRequestForm'
import SignatureBlock from '../components/settlement/report/SignatureBlock'
import RouteMapGallery from '../components/settlement/report/RouteMapGallery'
import BankBookCopies from '../components/settlement/report/BankBookCopies'

const NO_REQUESTS: PaymentRequest[] = []
const COMMITTEES: readonly string[] = ['operations', 'preparation'] satisfies Committee[]

export default function SettlementReportPage() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const navigate = useNavigate()
  const { appUser } = useAuth()
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const listCommitteeParam = searchParams.get('committee')
  // A batch can span both committees; the list's committee filter shows only one side of it.
  const listCommittee = COMMITTEES.includes(listCommitteeParam ?? '')
    ? (listCommitteeParam as Committee)
    : undefined
  const listHref = listCommittee
    ? `/admin/settlements?committee=${listCommittee}`
    : '/admin/settlements'
  const { currentProject } = useProject()
  const role = useProjectRole() ?? 'user'
  const isSuperAdmin = effectiveSystemRole(appUser) === 'super_admin'
  const closed = isProjectClosed(currentProject)
  const revertMutation = useRevertSettlementBatch()
  const [exporting, setExporting] = useState(false)
  const [includeBankBooks, setIncludeBankBooks] = useState(true)

  const settlementQuery = useSettlement(id)
  const { data: settlement, isLoading } = settlementQuery
  const committee = settlementCommitteeScope(role) ?? listCommittee
  const batchQuery = useSettlementBatch(settlement?.batchId, settlement?.projectId, committee)
  const { data: batchSettlements, isLoading: batchLoading } = batchQuery
  const settlements =
    batchSettlements && batchSettlements.length > 0
      ? batchSettlements
      : settlement
        ? [settlement]
        : []

  // A legacy mixed-currency request appears in both the KRW and USD docs.
  const allRequestIds = [...new Set(settlements.flatMap((s) => s.requestIds))]
  const requestsQuery = useRequestsByIds(allRequestIds)
  const { data: loadedRequests, isLoading: requestsLoading } = requestsQuery
  const originalRequests = loadedRequests ?? NO_REQUESTS

  // Sizes are stored on the request docs that the PDF export reads too, so a
  // toggle here carries straight into the PDF.
  const receiptSizeToggle = useReceiptSizeToggle(
    originalRequests,
    currentProject?.id,
    isStaff(role) && !closed,
    currentProject?.defaultReceiptDisplaySize
  )

  const requesterUids = [...new Set(originalRequests.map((r) => r.requestedBy.uid))]
  const { data: payeeUsers, isLoading: usersLoading } = useUsersByUids(requesterUids)

  // Older settlements have no createdBySignature snapshot; fall back to the profile.
  const { data: creatorUser } = useUser(
    settlement?.createdBySignature === undefined ? settlement?.createdBy?.uid : undefined
  )
  const creatorSignature = settlement?.createdBySignature || creatorUser?.signature || null
  const creatorName = settlement?.createdBy?.name || ''

  const isCorporateCard = settlements.some((s) => s.isCorporateCard)
  const corporateCardTitle =
    currentProject?.corporateCardReportTitle || t('settlement.corporateCardReport')

  const handleRevert = async () => {
    if (!settlement) return
    try {
      await revertMutation.mutateAsync({
        batchId: settlement.batchId,
        projectId: settlement.projectId
      })
      toast({ variant: 'success', message: t('settlement.revertSuccess') })
      navigate(listHref)
    } catch (err) {
      if (err instanceof SettlementRevertBlockedError) {
        toast({
          variant: 'danger',
          message: t('settlement.revertBlockedByOtherBatch', {
            count: err.blockingSettlementIds.length
          })
        })
        return
      }
      console.error('Failed to revert settlement batch:', err)
      const detail = err instanceof Error ? err.message : String(err)
      toast({ variant: 'danger', message: `${t('settlement.revertFailed')}: ${detail}` })
    }
  }

  const handleExportPdf = async () => {
    if (settlements.length === 0 || exporting) return
    const printWindow = openPrintWindow(t('settlement.exporting'))
    if (!printWindow) {
      toast({ variant: 'danger', message: t('settlement.popupBlocked') })
      return
    }
    setExporting(true)
    try {
      await exportBatchSettlementPdf(
        printWindow,
        settlements,
        currentProject?.documentNo || '',
        currentProject?.name || '',
        currentProject?.perKmRate ?? DEFAULT_PER_KM_RATE,
        {
          includeBankBooks,
          originalRequests,
          payeeUsers,
          reportTitle: isCorporateCard ? corporateCardTitle : undefined,
          createdBySignature: creatorSignature,
          createdByName: creatorName,
          defaultReceiptDisplaySize: currentProject?.defaultReceiptDisplaySize
        }
      )
    } catch (err) {
      console.error('PDF export failed:', err)
      toast({ variant: 'danger', message: t('settlement.pdfExportFailed') })
    } finally {
      setExporting(false)
    }
  }

  const isDataLoading =
    isLoading ||
    batchLoading ||
    (allRequestIds.length > 0 && requestsLoading) ||
    (requesterUids.length > 0 && usersLoading)
  if (isDataLoading) {
    return (
      <Layout>
        <div className="mx-auto max-w-4xl">
          <DetailSkeleton />
        </div>
      </Layout>
    )
  }
  const failedQueries = [settlementQuery, batchQuery, requestsQuery].filter(
    (q) => q.error && !q.data
  )
  if (failedQueries.length > 0) {
    return (
      <Layout>
        <LoadErrorBanner
          onRetry={() => failedQueries.forEach((q) => q.refetch())}
          retrying={failedQueries.some((q) => q.isFetching)}
        />
      </Layout>
    )
  }
  if (
    !settlement ||
    (currentProject && settlement.projectId !== currentProject.id) ||
    (committee && settlement.committee !== committee)
  ) {
    return (
      <Layout>
        <EmptyState title={t('detail.notFound')} />
      </Layout>
    )
  }

  const currency = batchCurrency(settlements)
  const payees = uniquePayees(settlements, originalRequests)
  const needsIndividualForms = needsSeparateForms(settlements, originalRequests)
  const payeeDisplay = needsIndividualForms
    ? `${t('settlement.multiPayee')} (${t('settlement.payeeCount', { count: payees.length })})`
    : payees[0]
  const bankDisplay = needsIndividualForms
    ? t('settlement.seeBelow')
    : `${settlements[0].bankName} ${settlements[0].bankAccount}`
  const committeeLabel = [...new Set(settlements.map((s) => s.committee))]
    .map((c) => t(`committee.${c}`))
    .join(' / ')
  const totals = reportTotals(settlements)
  const allItems = settlements.flatMap((s) => s.items)
  const title = isCorporateCard
    ? corporateCardTitle
    : settlements.length > 1
      ? t('settlement.batchReport')
      : t('settlement.reportTitle')

  return (
    <Layout>
      <article className="finance-panel mx-auto max-w-4xl rounded-lg p-3 sm:p-6">
        <ReportToolbar
          listHref={listHref}
          showBankBookToggle={!isCorporateCard}
          includeBankBooks={includeBankBooks}
          onIncludeBankBooksChange={setIncludeBankBooks}
          exporting={exporting}
          onExportPdf={handleExportPdf}
          canRevert={isSuperAdmin && !closed && !committee}
          reverting={revertMutation.isPending}
          onRevert={handleRevert}
        />

        <header className="mb-6">
          <h2 className="text-xl font-bold text-finance-text">{title}</h2>
          <p className="text-sm text-finance-muted">
            {isCorporateCard ? corporateCardTitle : t('settlement.reportSubtitle')}
          </p>
        </header>

        <InfoGrid
          className="mb-6"
          items={[
            { label: t('field.payee'), value: payeeDisplay },
            ...(!isCorporateCard ? [{ label: t('field.bankAndAccount'), value: bankDisplay }] : []),
            {
              label: t('settlement.settlementDate'),
              value: formatFirestoreDate(settlement.createdAt)
            },
            { label: t('committee.label'), value: committeeLabel },
            { label: t('settlement.requestCount'), value: String(allRequestIds.length) }
          ]}
        />

        <BudgetCodeSummaryTable
          items={allItems}
          totalAmount={totals.krw}
          totalAmountUsd={totals.usd}
        />

        {payees.length > 1 && (
          <PayeeSummaryTable
            settlements={settlements}
            isCorporateCard={isCorporateCard}
            totalAmount={totals.krw}
            totalAmountUsd={totals.usd}
          />
        )}

        {needsIndividualForms ? (
          originalRequests.map((req, idx) => (
            <IndividualRequestForm
              key={req.id}
              request={req}
              index={idx}
              currency={currency}
              isCorporateCard={isCorporateCard}
              requesterSignature={
                settlements.find((s) => s.requestIds.includes(req.id))?.requestedBySignature
              }
              receiptSizeToggle={receiptSizeToggle}
            />
          ))
        ) : (
          <>
            <div className="mb-6 flex items-end justify-between gap-4 border-t border-finance-border pt-4">
              <SignatureBlock
                label={t('field.requestedBy')}
                signature={creatorSignature}
                signatureAlt="creator signature"
                name={creatorName}
              />
              <SignatureBlock
                label={t('field.approvedBy')}
                signature={settlements[0]?.approvalSignature}
                signatureAlt="signature"
                name={settlements[0]?.approvedBy?.name}
                centered
              />
            </div>
            <RouteMapGallery items={allItems} />
            <ReceiptGallery
              receipts={settlements.flatMap((s) => s.receipts)}
              {...receiptSizeToggle}
            />
          </>
        )}

        {includeBankBooks && !isCorporateCard && (
          <BankBookCopies
            settlements={settlements}
            originalRequests={originalRequests}
            payeeUsers={payeeUsers}
          />
        )}
      </article>
    </Layout>
  )
}
