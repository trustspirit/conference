import { useState, useRef, useCallback } from 'react'
import { useNavigate, useParams, Link, useBlocker } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Banner, Checkbox, TextArea, useToast } from 'trust-ui-react'
import { httpsCallable } from 'firebase/functions'
import { functions } from '@conference/firebase'
import { queryKeys } from '../hooks/queries/queryKeys'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { useRequest, useOwnResubmission } from '../hooks/queries/useRequests'
import { useUploadReceipts } from '../hooks/queries/useCloudFunctions'
import type { PaymentRequest } from '../types'
import Layout from '../components/Layout'
import EmptyState from '../components/EmptyState'
import ProcessingOverlay from '../components/ProcessingOverlay'
import FileUpload from '../components/FileUpload'
import ConfirmModal from '../components/ConfirmModal'
import CurrencySplitDialog from '../components/CurrencySplitDialog'
import InlineSignaturePad from '../components/InlineSignaturePad'
import InlineBankBookUpload from '../components/InlineBankBookUpload'
import { FormSkeleton } from '../components/skeletons'
import BankBookFileField from '../components/requestForm/BankBookFileField'
import FormErrorSummary from '../components/requestForm/FormErrorSummary'
import LeaveFormDialog from '../components/requestForm/LeaveFormDialog'
import RequestFormActions from '../components/requestForm/RequestFormActions'
import RequestItemsSection from '../components/requestForm/RequestItemsSection'
import RequesterFields from '../components/requestForm/RequesterFields'
import { focusFirstInvalid } from '../components/requestForm/focusFirstInvalid'
import {
  DEFAULT_SESSION,
  isOnlyCarTransport,
  isValidItem,
  itemsDiffer,
  validateRequestForm,
  type RequesterValues
} from '../components/requestForm/requestFormModel'
import {
  attachRouteMaps,
  buildRequestPayload,
  collectProfileUpdates,
  uploadReceiptFiles,
  uploadVendorBankBook
} from '../components/requestForm/submitRequest'
import { useBeforeUnloadGuard } from '../components/requestForm/useBeforeUnloadGuard'
import { useFieldErrors } from '../components/requestForm/useFieldErrors'
import { useRequestItems, type ItemUpdate } from '../components/requestForm/useRequestItems'
import { useRequestSubmission } from '../components/requestForm/useRequestSubmission'
import { sumByCurrency } from '../lib/currency'
import { staleRouteMapPaths } from '../lib/routePaths'

const RESUBMITTABLE_STATUSES = ['rejected', 'cancelled', 'force_rejected']

export default function ResubmitPage() {
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const { currentProject } = useProject()
  const { data: original, isLoading } = useRequest(id)
  const ownResubmission = useOwnResubmission(id, user?.uid)
  const ownResubmissionId = ownResubmission.data

  const notice = (message: string) => (
    <Layout>
      <div className="mx-auto max-w-4xl">
        <EmptyState title={message} />
      </div>
    </Layout>
  )

  if (isLoading || ownResubmission.isPending)
    return (
      <Layout>
        <div className="mx-auto max-w-4xl">
          <FormSkeleton fields={8} columns={2} />
        </div>
      </Layout>
    )
  if (!original) return notice(t('detail.notFound'))
  if (!RESUBMITTABLE_STATUSES.includes(original.status)) return notice(t('approval.rejectedOnly'))
  if (original.requestedBy.uid !== user?.uid) return notice(t('detail.notFound'))
  if (original.projectId !== currentProject?.id) return notice(t('detail.notFound'))
  if (ownResubmission.isError) return notice(t('common.loadError'))
  if (ownResubmissionId)
    return (
      <Layout>
        <div className="finance-panel-soft mx-auto max-w-4xl rounded-lg px-5 py-8">
          <p className="text-sm text-finance-body">
            {t('approval.alreadyResubmitted')}{' '}
            <Link
              to={`/request/${ownResubmissionId}`}
              className="font-semibold text-finance-primary underline underline-offset-2"
            >
              {t('approval.viewResubmission')}
            </Link>
          </p>
        </div>
      </Layout>
    )

  return <ResubmitForm key={original.id} original={original} />
}

function ResubmitForm({ original }: { original: PaymentRequest }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { user, appUser, updateAppUser } = useAuth()
  const { currentProject } = useProject()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const uploadReceiptsMutation = useUploadReceipts()

  const [values, setValues] = useState<RequesterValues>({
    payee: original.payee,
    phone: original.phone,
    bankName: original.bankName,
    bankAccount: original.bankAccount,
    date: original.date,
    committee: original.committee
  })
  const { items, updateItem, removeItem, addItem, setRoutePath, routePathsRef } = useRequestItems(
    () => original.items
  )
  const [files, setFiles] = useState<File[]>([])
  const [comments, setComments] = useState(original.comments)
  const [showConfirm, setShowConfirm] = useState(false)
  const isVendorRequest = original.isVendorRequest || false
  const isCorporateCard = original.isCorporateCard || false
  const [vendorBankBookFile, setVendorBankBookFile] = useState<File | null>(null)
  const [vendorBankBookError, setVendorBankBookError] = useState<string | null>(null)
  const [inlineBankBookFile, setInlineBankBookFile] = useState<File | null>(null)
  const [inlineBankBookError, setInlineBankBookError] = useState<string | null>(null)
  const [inlineSignature, setInlineSignature] = useState('')
  const { errors, setErrors, clear: clearErrors } = useFieldErrors()
  const staleMapPathsRef = useRef<string[]>([])
  const formRef = useRef<HTMLFormElement>(null)
  const summaryRef = useRef<HTMLDivElement>(null)

  // Runs only after the resubmission exists: until then the original is the sole
  // record of the trip, and a failed or abandoned submit must leave it intact.
  const cleanupStaleRouteMaps = () => {
    const paths = staleMapPathsRef.current
    staleMapPathsRef.current = []
    if (paths.length === 0) return
    const deleteFiles = httpsCallable<{ requestId: string; paths: string[] }>(
      functions,
      'deleteStorageFiles'
    )
    deleteFiles({ requestId: original.id, paths }).catch(() => {})
  }

  const { submitting, submit, splitDialogProps } = useRequestSubmission(() => {
    cleanupStaleRouteMaps()
    toast({ variant: 'success', message: t('approval.resubmitSuccess') })
    navigate('/my-requests')
  })

  const needsBankBook =
    !isVendorRequest && !isCorporateCard && !appUser?.bankBookUrl && !appUser?.bankBookDriveUrl
  const needsSignature = !isVendorRequest && !appUser?.signature

  const validItems = items.filter(isValidItem)
  const validTotals = sumByCurrency(validItems)
  const onlyCarTransport = isOnlyCarTransport(items)
  const errorFor = (field: string) => errors.find((e) => e.field === field)?.message

  const requesterOrCommentsChanged =
    values.payee !== original.payee ||
    values.phone !== original.phone ||
    values.bankName !== original.bankName ||
    values.bankAccount !== original.bankAccount ||
    values.date !== original.date ||
    values.committee !== original.committee ||
    comments !== original.comments
  const hasChanges =
    requesterOrCommentsChanged || files.length > 0 || itemsDiffer(original.items, validItems)
  const hasUnsavedInput =
    hasChanges ||
    vendorBankBookFile !== null ||
    inlineBankBookFile !== null ||
    inlineSignature !== ''

  const blocker = useBlocker(({ nextLocation }) => {
    if (submitting) return false
    if (showConfirm) return true
    if (nextLocation.pathname.startsWith('/request/')) return false
    return hasUnsavedInput
  })

  useBeforeUnloadGuard(useCallback(() => hasUnsavedInput, [hasUnsavedInput]))

  const patchValues = (patch: Partial<RequesterValues>) => {
    setValues((prev) => ({ ...prev, ...patch }))
    clearErrors(...(Object.keys(patch) as (keyof RequesterValues)[]))
  }

  const handleItemUpdate = (index: number, update: ItemUpdate) => {
    updateItem(index, update)
    clearErrors('items', 'receipts')
  }

  const handleInlineSignature = useCallback(
    (signature: string) => {
      setInlineSignature(signature)
      if (signature) clearErrors('signature')
    },
    [clearErrors]
  )

  const handlePreSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    const validationErrors = validateRequestForm(
      {
        values,
        items,
        isVendorRequest,
        isCorporateCard,
        hasReceipts: files.length > 0 || original.receipts.length > 0,
        appUser,
        inlineSignature,
        hasInlineBankBook: !!inlineBankBookFile,
        hasVendorBankBook: !!vendorBankBookFile || !!original.vendorBankBookUrl
      },
      t
    )
    if (!hasChanges) validationErrors.push({ field: 'changes', message: t('validation.noChanges') })
    setErrors(validationErrors)
    if (validationErrors.length > 0) {
      focusFirstInvalid(formRef.current, validationErrors, summaryRef.current)
      return
    }
    setShowConfirm(true)
  }

  const handleSubmit = () => {
    if (!user || !appUser || !currentProject) return
    setShowConfirm(false)
    const projectId = currentProject.id

    void submit(async () => {
      const receipts =
        files.length > 0
          ? await uploadReceiptFiles(
              uploadReceiptsMutation.mutateAsync,
              files,
              values.committee,
              projectId
            )
          : onlyCarTransport
            ? []
            : original.receipts

      const { items: finalItems, failedCount } = await attachRouteMaps(
        items,
        routePathsRef.current,
        values.committee,
        projectId
      )
      if (failedCount > 0) {
        toast({ variant: 'info', message: t('form.routeMapCaptureFailed', { count: failedCount }) })
      }
      staleMapPathsRef.current = staleRouteMapPaths(original.items, finalItems)

      const vendorBankBook =
        isVendorRequest && vendorBankBookFile
          ? await uploadVendorBankBook(vendorBankBookFile)
          : { storagePath: original.vendorBankBookPath, url: original.vendorBankBookUrl }

      if (!isVendorRequest) {
        const profileUpdates = await collectProfileUpdates({
          appUser,
          values,
          isCorporateCard,
          inlineBankBookFile,
          inlineSignature
        })
        if (Object.keys(profileUpdates).length > 0) {
          await updateAppUser(profileUpdates)
          queryClient.invalidateQueries({ queryKey: queryKeys.users.all() })
        }
      }

      const payload = buildRequestPayload({
        projectId,
        values,
        session: DEFAULT_SESSION,
        items: finalItems,
        receipts,
        requester: user,
        appUser,
        inlineSignature,
        comments,
        originalRequestId: original.id,
        isVendorRequest,
        isCorporateCard,
        vendorBankBook: { path: vendorBankBook.storagePath, url: vendorBankBook.url }
      })
      return { payload, items: finalItems, receipts }
    })
  }

  return (
    <Layout>
      {original.rejectionReason && (
        <Banner
          status="danger"
          className="mx-auto mb-4 max-w-4xl"
          title={t('approval.rejectionReason')}
          description={<span className="whitespace-pre-wrap">{original.rejectionReason}</span>}
        />
      )}

      <form
        ref={formRef}
        onSubmit={handlePreSubmit}
        noValidate
        className="finance-panel mx-auto max-w-4xl rounded-lg p-4 sm:p-6"
      >
        <h1 className="mb-1 finance-page-title">{t('approval.resubmitTitle')}</h1>
        <p className="mb-6 text-sm text-finance-muted">{t('approval.resubmitDescription')}</p>

        {original.isVendorRequest && (
          <div className="mb-4 rounded-lg border border-finance-warning-border bg-finance-warning-bg p-3">
            <Checkbox checked onChange={() => {}} label={t('form.vendorRequest')} disabled />
            <p className="ml-6 mt-1 text-xs text-finance-muted">{t('form.vendorRequestHint')}</p>
          </div>
        )}

        <FormErrorSummary ref={summaryRef} errors={errors} />

        <RequesterFields
          values={values}
          onChange={patchValues}
          session={DEFAULT_SESSION}
          errors={errors}
          isVendorRequest={isVendorRequest}
          isCorporateCard={isCorporateCard}
        />

        <RequestItemsSection
          items={items}
          hint={`(${t('form.currencyToggleHint')}.)`}
          errors={errors.filter((e) => e.field === 'items')}
          perKmRate={currentProject?.perKmRate}
          onUpdate={handleItemUpdate}
          onRemove={removeItem}
          onAdd={addItem}
          onRoutePathChange={setRoutePath}
        />

        <FileUpload
          files={files}
          onFilesChange={(next) => {
            setFiles(next)
            clearErrors('receipts')
          }}
          required={!onlyCarTransport}
          disabled={onlyCarTransport}
          error={errorFor('receipts')}
          existingCount={onlyCarTransport ? 0 : original.receipts.length}
          existingLabel={t('form.existingReceiptsKept', { count: original.receipts.length })}
          existingFiles={
            onlyCarTransport
              ? []
              : original.receipts.map((r) => ({ url: r.url, fileName: r.fileName }))
          }
        />

        {isVendorRequest && (
          <div className="mb-6" data-field="vendorBankBook">
            <BankBookFileField
              label={t('form.vendorBankBook')}
              hint={t('form.vendorBankBookHint')}
              file={vendorBankBookFile}
              error={vendorBankBookError ?? errorFor('vendorBankBook') ?? null}
              onFileChange={(file) => {
                setVendorBankBookFile(file)
                if (file) clearErrors('vendorBankBook')
              }}
              onErrorChange={setVendorBankBookError}
              existingUrl={original.vendorBankBookUrl}
              existingNotice={t('form.vendorBankBookExisting')}
              showPreview
            />
          </div>
        )}

        {needsBankBook && (
          <InlineBankBookUpload
            file={inlineBankBookFile}
            error={inlineBankBookError}
            requiredError={errorFor('bankBook')}
            onFileChange={(file) => {
              setInlineBankBookFile(file)
              if (file) clearErrors('bankBook')
            }}
            onErrorChange={setInlineBankBookError}
          />
        )}

        {needsSignature && (
          <div data-field="signature">
            <InlineSignaturePad onChange={handleInlineSignature} />
          </div>
        )}

        <div className="mb-6">
          <TextArea
            label={t('field.comments')}
            value={comments}
            onChange={(e) => {
              setComments(e.target.value)
              clearErrors()
            }}
            rows={3}
            autoResize
            maxRows={8}
            fullWidth
          />
        </div>

        <RequestFormActions
          leading={
            <Link
              to={`/request/${original.id}`}
              className="text-sm text-finance-muted hover:text-finance-primary hover:underline"
            >
              {t('approval.originalRequest')}
            </Link>
          }
          submitLabel={t('approval.resubmit')}
          submitting={submitting}
        />
      </form>

      <CurrencySplitDialog {...splitDialogProps} />

      <ProcessingOverlay open={submitting} text={t('common.processingMessage')} />

      <ConfirmModal
        open={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={handleSubmit}
        title={t('approval.resubmitTitle')}
        items={[{ label: t('field.payee'), value: values.payee }]}
        totalAmount={validTotals.krw}
        totalAmountUsd={validTotals.usd}
        confirmLabel={t('approval.resubmitConfirm')}
        requestItems={validItems}
        receiptFiles={files.length > 0 ? files : undefined}
        isPending={submitting}
      />

      <LeaveFormDialog blocker={blocker} />
    </Layout>
  )
}
