import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate, useBlocker } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Banner, Button, Dialog, Select, TextArea, useToast } from 'trust-ui-react'
import { queryKeys } from '../hooks/queries/queryKeys'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { useMyRequests } from '../hooks/queries/useRequests'
import { useUploadReceipts } from '../hooks/queries/useCloudFunctions'
import { useProjectRole } from '../hooks/useProjectRole'
import type { Committee, RequestItem } from '../types'
import Layout from '../components/Layout'
import ProcessingOverlay from '../components/ProcessingOverlay'
import FileUpload from '../components/FileUpload'
import ConfirmModal from '../components/ConfirmModal'
import CurrencySplitDialog from '../components/CurrencySplitDialog'
import InlineSignaturePad from '../components/InlineSignaturePad'
import InlineBankBookUpload from '../components/InlineBankBookUpload'
import ReviewChecklist from '../components/ReviewChecklist'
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
  profileRequesterValues,
  todayIsoDate,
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
import { SUBMISSION_CHECKLIST } from '../constants/reviewChecklist'
import { formatTotals, sumByCurrency } from '../lib/currency'
import { isProjectClosed } from '../lib/projectClosed'
import { canCreateVendorRequest } from '../lib/roles'

const DRAFT_KEY = 'request-form-draft'

type RequestType = 'regular' | 'vendor' | 'corporate_card'

interface DraftData {
  payee: string
  phone: string
  bankName: string
  bankAccount: string
  date: string
  committee: Committee
  items: RequestItem[]
  comments: string
  isVendorRequest?: boolean
  isCorporateCard?: boolean
  savedAt: string
}

function loadDraft(): DraftData | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function saveDraft(data: Omit<DraftData, 'savedAt'>) {
  sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...data, savedAt: new Date().toISOString() }))
}

function clearDraft() {
  sessionStorage.removeItem(DRAFT_KEY)
}

const VENDOR_REQUESTER: Omit<RequesterValues, 'date'> = {
  payee: '',
  phone: '',
  bankName: '',
  bankAccount: '',
  committee: 'preparation'
}

const CORPORATE_CARD_EXCLUDED_CHECKS = ['bankBookNameMatches', 'bankBookCorrect']

export default function RequestFormPage() {
  const { t, i18n } = useTranslation()
  const { toast } = useToast()
  const { user, appUser, updateAppUser } = useAuth()
  const { currentProject } = useProject()
  const navigate = useNavigate()
  const projectRole = useProjectRole()
  const queryClient = useQueryClient()
  const uploadReceiptsMutation = useUploadReceipts()
  const { data: myRequests = [] } = useMyRequests(currentProject?.id, user?.uid)

  const [draft] = useState(loadDraft)
  const [values, setValues] = useState<RequesterValues>(() => {
    const profile = profileRequesterValues(appUser)
    return {
      payee: draft?.payee || profile.payee,
      phone: draft?.phone || profile.phone,
      bankName: draft?.bankName || profile.bankName,
      bankAccount: draft?.bankAccount || profile.bankAccount,
      date: draft?.date || todayIsoDate(),
      committee: draft?.committee || profile.committee
    }
  })
  const { items, updateItem, removeItem, addItem, setRoutePath, resetItems, routePathsRef } =
    useRequestItems(() => draft?.items ?? [])
  const [files, setFiles] = useState<File[]>([])
  const [comments, setComments] = useState(draft?.comments || '')
  const [showConfirm, setShowConfirm] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [showDraftBanner, setShowDraftBanner] = useState(!!draft)
  const [confirmClearDraft, setConfirmClearDraft] = useState(false)
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null)
  const [isVendorRequest, setIsVendorRequest] = useState(draft?.isVendorRequest || false)
  const [isCorporateCard, setIsCorporateCard] = useState(draft?.isCorporateCard || false)
  const [vendorBankBookFile, setVendorBankBookFile] = useState<File | null>(null)
  const [vendorBankBookError, setVendorBankBookError] = useState<string | null>(null)
  const [inlineBankBookFile, setInlineBankBookFile] = useState<File | null>(null)
  const [inlineBankBookError, setInlineBankBookError] = useState<string | null>(null)
  const [inlineSignature, setInlineSignature] = useState('')
  const { errors, setErrors, clear: clearErrors } = useFieldErrors()
  const formRef = useRef<HTMLFormElement>(null)
  const summaryRef = useRef<HTMLDivElement>(null)

  const { submitting, submit, splitDialogProps } = useRequestSubmission(() => {
    setSubmitted(true)
    clearDraft()
    toast({ variant: 'success', message: t('form.submitSuccess') })
    navigate('/')
  })

  const showRequestTypeDropdown = projectRole
    ? canCreateVendorRequest(projectRole, values.committee)
    : false
  const needsBankBook =
    !isVendorRequest && !isCorporateCard && !appUser?.bankBookUrl && !appUser?.bankBookDriveUrl
  const needsSignature = !isVendorRequest && !appUser?.signature
  const requestType: RequestType = isCorporateCard
    ? 'corporate_card'
    : isVendorRequest
      ? 'vendor'
      : 'regular'

  const validItems = items.filter(isValidItem)
  const validTotals = sumByCurrency(validItems)
  const onlyCarTransport = isOnlyCarTransport(items)
  const errorFor = (field: string) => errors.find((e) => e.field === field)?.message

  const hasContent = useCallback(() => {
    const hasItems = items.some((item) => item.description || item.amount > 0)
    return hasItems || comments.trim().length > 0
  }, [items, comments])

  const saveDraftNow = useCallback(() => {
    if (!submitted && hasContent()) {
      saveDraft({ ...values, items, comments, isVendorRequest, isCorporateCard })
    }
  }, [values, items, comments, isVendorRequest, isCorporateCard, hasContent, submitted])

  useEffect(() => {
    const timer = setTimeout(saveDraftNow, 500)
    return () => clearTimeout(timer)
  }, [saveDraftNow])

  const blocker = useBlocker(({ nextLocation }) => {
    if (submitted) return false
    if (submitting) return false
    if (showConfirm) return true
    if (nextLocation.pathname === '/settings') return false
    return hasContent()
  })

  useBeforeUnloadGuard(useCallback(() => hasContent() && !submitted, [hasContent, submitted]))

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

  const handleClearDraft = () => {
    clearDraft()
    setValues({ ...profileRequesterValues(appUser), date: todayIsoDate() })
    resetItems()
    setComments('')
    setFiles([])
    setIsVendorRequest(false)
    setIsCorporateCard(false)
    setVendorBankBookFile(null)
    setVendorBankBookError(null)
    setInlineBankBookFile(null)
    setInlineBankBookError(null)
    setInlineSignature('')
    setErrors([])
    setShowDraftBanner(false)
    setConfirmClearDraft(false)
  }

  const handleVendorToggle = (checked: boolean) => {
    setIsVendorRequest(checked)
    if (checked) {
      setValues((prev) => ({ ...prev, ...VENDOR_REQUESTER }))
      setInlineBankBookFile(null)
      setInlineBankBookError(null)
      setInlineSignature('')
    } else {
      setValues((prev) => ({ ...prev, ...profileRequesterValues(appUser) }))
      setVendorBankBookFile(null)
      setVendorBankBookError(null)
    }
  }

  const handleRequestTypeChange = (type: RequestType) => {
    if (type === 'vendor') {
      handleVendorToggle(true)
      setIsCorporateCard(false)
    } else {
      if (isVendorRequest) handleVendorToggle(false)
      setIsCorporateCard(type === 'corporate_card')
    }
    setErrors([])
  }

  const handlePreSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    const validationErrors = validateRequestForm(
      {
        values,
        items,
        isVendorRequest,
        isCorporateCard,
        hasReceipts: files.length > 0,
        appUser,
        inlineSignature,
        hasInlineBankBook: !!inlineBankBookFile,
        hasVendorBankBook: !!vendorBankBookFile
      },
      t
    )
    setErrors(validationErrors)
    if (validationErrors.length > 0) {
      focusFirstInvalid(formRef.current, validationErrors, summaryRef.current)
      return
    }

    // A mixed-currency form is split into two single-currency requests on submit,
    // so match per currency: warn if the KRW half OR the USD half equals an
    // existing live request's matching-currency total.
    const duplicate = myRequests.find(
      (r) =>
        ['pending', 'reviewed', 'approved', 'settled'].includes(r.status) &&
        ((validTotals.krw > 0 && r.totalAmount === validTotals.krw) ||
          (validTotals.usd > 0 && (r.totalAmountUsd || 0) === validTotals.usd))
    )
    if (duplicate) {
      setDuplicateWarning(
        t('validation.duplicateAmount', {
          amount: formatTotals(validTotals.krw, validTotals.usd),
          date: duplicate.date
        })
      )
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
          : []

      const { items: finalItems, failedCount } = await attachRouteMaps(
        items,
        routePathsRef.current,
        values.committee,
        projectId
      )
      if (failedCount > 0) {
        toast({ variant: 'info', message: t('form.routeMapCaptureFailed', { count: failedCount }) })
      }

      const vendorBankBook =
        isVendorRequest && vendorBankBookFile
          ? await uploadVendorBankBook(vendorBankBookFile)
          : undefined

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
        originalRequestId: null,
        isVendorRequest,
        isCorporateCard,
        vendorBankBook: { path: vendorBankBook?.storagePath, url: vendorBankBook?.url }
      })
      return { payload, items: finalItems, receipts }
    })
  }

  if (isProjectClosed(currentProject)) return <Layout>{null}</Layout>

  const checklistExcludes = isCorporateCard ? CORPORATE_CARD_EXCLUDED_CHECKS : undefined

  return (
    <Layout>
      {showDraftBanner && (
        <Banner
          status="info"
          className="mx-auto mb-4 max-w-4xl"
          title={t('form.draftRestored')}
          description={
            draft?.savedAt ? new Date(draft.savedAt).toLocaleString(i18n.language) : undefined
          }
          actions={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirmClearDraft(true)}
            >
              {t('form.draftClear')}
            </Button>
          }
          onDismiss={() => setShowDraftBanner(false)}
          dismissLabel={t('common.close')}
        />
      )}

      <div className="mx-auto mb-4 max-w-4xl lg:hidden">
        <ReviewChecklist
          items={SUBMISSION_CHECKLIST}
          stage="submission"
          excludeKeys={checklistExcludes}
        />
      </div>

      <div className="flex justify-center gap-6">
        <form
          ref={formRef}
          onSubmit={handlePreSubmit}
          noValidate
          className="finance-panel min-w-0 max-w-4xl flex-1 rounded-lg p-4 sm:p-6"
        >
          <h1 className="mb-1 finance-page-title">{t('form.title')}</h1>
          <p className="mb-6 hidden text-sm text-finance-muted sm:block">{t('form.subtitle')}</p>

          {showRequestTypeDropdown && (
            <div className="mb-4">
              <Select
                options={[
                  { value: 'regular', label: t('form.requestTypeRegular') },
                  { value: 'vendor', label: t('form.requestTypeVendor') },
                  { value: 'corporate_card', label: t('form.requestTypeCorporateCard') }
                ]}
                value={requestType}
                onChange={(v) => handleRequestTypeChange(v as RequestType)}
                label={t('form.requestType')}
                fullWidth
              />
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
            hint={`${t('form.itemsHint')}. (${t('form.currencyToggleHint')}.)`}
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
              onChange={(e) => setComments(e.target.value)}
              rows={3}
              autoResize
              maxRows={8}
              fullWidth
            />
          </div>

          <RequestFormActions
            leading={
              <span className="text-sm font-semibold tabular-nums text-finance-text sm:hidden">
                {t('field.totalAmount')} {formatTotals(validTotals.krw, validTotals.usd)}
              </span>
            }
            submitLabel={t('form.submitRequest')}
            submitting={submitting}
          />
        </form>

        <div className="hidden shrink-0 lg:block">
          <ReviewChecklist
            items={SUBMISSION_CHECKLIST}
            stage="submission"
            excludeKeys={checklistExcludes}
          />
        </div>
      </div>

      <ConfirmModal
        open={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={handleSubmit}
        title={t('form.confirmTitle')}
        items={[
          { label: t('field.payee'), value: values.payee },
          { label: t('field.date'), value: values.date },
          ...(!isCorporateCard
            ? [
                {
                  label: t('field.bankAndAccount'),
                  value: `${values.bankName} ${values.bankAccount}`
                }
              ]
            : []),
          { label: t('field.committee'), value: t(`committee.${values.committee}`) }
        ]}
        totalAmount={validTotals.krw}
        totalAmountUsd={validTotals.usd}
        confirmLabel={t('form.confirmSubmit')}
        requestItems={validItems}
        receiptFiles={files}
        isPending={submitting}
      />

      <ProcessingOverlay open={submitting} text={t('common.processingMessage')} />

      <Dialog open={duplicateWarning !== null} onClose={() => setDuplicateWarning(null)} size="sm">
        <Dialog.Title onClose={() => setDuplicateWarning(null)}>
          {t('validation.duplicateTitle')}
        </Dialog.Title>
        <Dialog.Content>
          <p className="text-sm">{duplicateWarning}</p>
        </Dialog.Content>
        <Dialog.Actions>
          <Button variant="outline" onClick={() => setDuplicateWarning(null)}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setDuplicateWarning(null)
              setShowConfirm(true)
            }}
          >
            {t('validation.duplicateProceed')}
          </Button>
        </Dialog.Actions>
      </Dialog>

      <Dialog open={confirmClearDraft} onClose={() => setConfirmClearDraft(false)} size="sm">
        <Dialog.Title onClose={() => setConfirmClearDraft(false)}>
          {t('form.draftClear')}
        </Dialog.Title>
        <Dialog.Content>
          <p className="text-sm">{t('form.draftClearConfirm')}</p>
        </Dialog.Content>
        <Dialog.Actions>
          <Button variant="outline" onClick={() => setConfirmClearDraft(false)}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" onClick={handleClearDraft}>
            {t('form.draftClear')}
          </Button>
        </Dialog.Actions>
      </Dialog>

      <CurrencySplitDialog {...splitDialogProps} />

      <LeaveFormDialog blocker={blocker} onLeave={saveDraftNow} />
    </Layout>
  )
}
