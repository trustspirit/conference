import type {
  Settlement,
  PaymentRequest,
  AppUser,
  Currency,
  RequestItem,
  ReceiptDisplaySize
} from '../types'
import { formatFirestoreDate } from './utils'
import { UNIQUE_BUDGET_CODES } from '../constants/budgetCodes'
import { DEFAULT_PER_KM_RATE } from '../components/ItemRow'
import { formatAmount, formatTotals, getItemCurrency } from './currency'
import { resolveReceiptDisplaySize } from './receiptDisplaySize'
import { batchCurrency, itemsForCurrency } from './settlementBuilder'
import {
  expandReceiptImages,
  preloadImageUrl,
  preloadReceipts,
  type NumberedReceipt,
  type NumberedReceiptImage
} from './pdfReceipts'
import {
  t,
  tEn,
  bilingual,
  escapeHtml,
  signatureImg,
  buildPdfStyles,
  transportCells,
  renderReceiptSection,
  renderSignatureRow,
  renderBankBookSection,
  loadingDocumentHtml
} from './pdfTemplates'

export { expandReceiptImages } from './pdfReceipts'
export { signatureImg } from './pdfTemplates'

export interface PdfExportOptions {
  includeBankBooks?: boolean
  originalRequests?: PaymentRequest[]
  payeeUsers?: Map<string, AppUser>
  reportTitle?: string
  createdBySignature?: string | null
  createdByName?: string
  /** 프로젝트의 영수증 PDF 기본 크기. 개별 영수증의 명시값이 이보다 우선한다. */
  defaultReceiptDisplaySize?: ReceiptDisplaySize
}

type FormSource = Settlement | PaymentRequest

function isRequestSource(source: FormSource): source is PaymentRequest {
  return 'approvalSignature' in source && 'requestedBy' in source && 'status' in source
}

function sumItems(items: RequestItem[]) {
  let krw = 0
  let usd = 0
  for (const item of items) {
    if (getItemCurrency(item) === 'USD') usd += item.amount
    else krw += item.amount
  }
  return { krw, usd }
}

function budgetSummaryByCode(items: RequestItem[]) {
  const summary = new Map<number, { totalKrw: number; totalUsd: number }>()
  for (const item of items) {
    const entry = summary.get(item.budgetCode) || { totalKrw: 0, totalUsd: 0 }
    if (getItemCurrency(item) === 'USD') entry.totalUsd += item.amount
    else entry.totalKrw += item.amount
    summary.set(item.budgetCode, entry)
  }
  return summary
}

function uniqueApproverIds(settlements: Settlement[], originalRequests: PaymentRequest[]) {
  if (settlements.some((s) => s.approvers?.length)) {
    return [...new Set(settlements.flatMap((s) => s.approvers?.map((a) => a.uid) || []))]
  }
  const source = originalRequests.length > 0 ? originalRequests : settlements
  return [...new Set(source.map((r) => r.approvedBy?.uid).filter(Boolean))]
}

async function preloadBankBooks(
  settlements: Settlement[],
  originalRequests: PaymentRequest[],
  payeeUsers: Map<string, AppUser> | undefined
) {
  const seenPayees = new Set<string>()
  const entries: { payee: string; url: string }[] = []
  for (const s of settlements) {
    const payeeKey = `${s.payee}-${s.bankAccount}`
    if (seenPayees.has(payeeKey)) continue
    seenPayees.add(payeeKey)
    const req = originalRequests.find((r) => s.requestIds.includes(r.id))
    let url: string | undefined
    if (req?.isVendorRequest) {
      url = req.vendorBankBookUrl || s.bankBookUrl
    } else {
      // 정산 시점 스냅샷 우선, 없으면 사용자 프로필 fallback
      const profile = req ? payeeUsers?.get(req.requestedBy.uid) : undefined
      url = s.bankBookUrl || profile?.bankBookUrl || profile?.bankBookDriveUrl
    }
    if (url) entries.push({ payee: s.payee, url })
  }
  // Data URLs avoid CORS/auth failures inside the print window; a PDF bank book
  // expands into one image per page.
  const preloaded = await Promise.all(entries.map((bb) => preloadImageUrl(bb.url)))
  return entries.flatMap((bb, i) => preloaded[i].map((dataUrl) => ({ payee: bb.payee, dataUrl })))
}

function renderCover(params: {
  reportTitle: string
  reportSubtitle: string
  projectName: string
  documentNo: string
  payeeDisplay: string
  payeeCountSuffix: string
  bankDisplay: string | null
  dateStr: string
  committeeLabel: string
  requestCount: number
  items: RequestItem[]
  needsIndividualForms: boolean
  firstSettlement: Settlement
  options: PdfExportOptions
}) {
  const summary = budgetSummaryByCode(params.items)
  const grand = sumItems(params.items)
  const first = params.firstSettlement
  const budgetRows = UNIQUE_BUDGET_CODES.map((code) => {
    const entry = summary.get(code)
    if (!entry) return ''
    return `<tr>
          <td>${code}</td>
          <td>${t(`budgetCode.${code}`)} <span style="color:#999;">${tEn(`budgetCode.${code}`)}</span></td>
          <td class="text-right">${formatTotals(entry.totalKrw, entry.totalUsd)}</td>
        </tr>`
  }).join('')

  return `
  <h1>${escapeHtml(params.reportTitle)}</h1>
  ${params.projectName ? `<p class="subtitle" style="font-weight:600;">${escapeHtml(params.projectName)}</p>` : ''}
  <p class="subtitle">${escapeHtml(params.reportSubtitle)}</p>

  <div class="info-grid">
    <div><span class="label">${t('field.payee')}:</span> ${escapeHtml(params.payeeDisplay)}${params.payeeCountSuffix}</div>
    ${params.bankDisplay !== null ? `<div><span class="label">${t('field.bankAndAccount')}:</span> ${escapeHtml(params.bankDisplay)}</div>` : ''}
    <div><span class="label">${t('settlement.settlementDate')}:</span> ${escapeHtml(params.dateStr)}</div>
    ${params.committeeLabel ? `<div><span class="label">${t('committee.label')}:</span> ${params.committeeLabel}</div>` : ''}
    <div><span class="label">${t('settlement.requestCount')}:</span> ${params.requestCount}</div>
  </div>

  <h2>${t('settlement.budgetSummary')}</h2>
  <table>
    <thead><tr>
      <th>${bilingual('field.budgetCode')}</th>
      <th>${bilingual('field.comments')}</th>
      <th class="text-right">${bilingual('field.totalAmount')}</th>
    </tr></thead>
    <tbody>
      ${budgetRows}
      <tr class="total-row">
        <td colspan="2" class="text-right">${t('field.totalAmount')}</td>
        <td class="text-right">${formatTotals(grand.krw, grand.usd)}</td>
      </tr>
    </tbody>
  </table>

  ${renderSignatureRow({
    marginTop: 30,
    requesterLabel: 'Requested by',
    requesterSignatureHtml: signatureImg(params.options.createdBySignature, 'creator signature'),
    requesterName: params.options.createdByName || '',
    approverLabel: 'Approved by (signature of budget approver)',
    approverSignatureHtml: params.needsIndividualForms
      ? `<p style="font-size:11px; color:#666; font-style:italic;">${t('settlement.seeBelow')}</p>`
      : signatureImg(first.approvalSignature, 'signature'),
    approverName: params.needsIndividualForms ? 'Multi' : first.approvedBy?.name || ''
  })}

  <div style="margin-top:30px; border:1px solid #ddd; padding:12px; font-size:11px;">
    <p style="font-weight:600; margin-bottom:8px;">Area Office Finance Verification</p>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
      <div><p style="color:#666; font-size:10px;">Document No.</p><p style="font-weight:600;">${escapeHtml(params.documentNo) || '-'}</p></div>
      <div><p style="color:#666; font-size:10px;">Signature</p><div style="border-bottom:1px solid #ccc; height:30px;"></div></div>
      <div><p style="color:#666; font-size:10px;">Date approved</p><div style="border-bottom:1px solid #ccc; height:20px;"></div></div>
    </div>
    <div style="margin-top:8px;"><p style="color:#666; font-size:10px;">Additional Information / Comments</p><div style="border-bottom:1px solid #ccc; height:30px;"></div></div>
  </div>
  `
}

function renderPayeeSummary(settlements: Settlement[], isCorporateCard: boolean) {
  const grand = sumItems(settlements.flatMap((s) => s.items))
  const bankHeaders = isCorporateCard
    ? ''
    : `<th>${bilingual('field.bank')}</th><th>${bilingual('field.bankAccount')}</th>`
  const rows = settlements
    .map(
      (s, i) => `
            <tr>
              <td>${i + 1}</td>
              <td>${escapeHtml(s.payee)}</td>
              ${isCorporateCard ? '' : `<td>${escapeHtml(s.bankName || '')}</td><td>${escapeHtml(s.bankAccount || '')}</td>`}
              <td class="text-right">${formatTotals(s.totalAmount, s.totalAmountUsd || 0)}</td>
            </tr>`
    )
    .join('')
  return `
    <div class="page-break">
      <h2>${t('settlement.payeeSummary')}</h2>
      <table>
        <thead><tr>
          <th>#</th>
          <th>${bilingual('field.payee')}</th>
          ${bankHeaders}
          <th class="text-right">${bilingual('field.totalAmount')}</th>
        </tr></thead>
        <tbody>
          ${rows}
          <tr class="total-row">
            <td colspan="${isCorporateCard ? 2 : 4}" class="text-right">${t('field.totalAmount')}</td>
            <td class="text-right">${formatTotals(grand.krw, grand.usd)}</td>
          </tr>
        </tbody>
      </table>
    </div>`
}

function renderIndividualForm(params: {
  source: FormSource
  formIdx: number
  items: RequestItem[]
  settlements: Settlement[]
  isCorporateCard: boolean
  perKmRate: number
}) {
  const { source, items, isCorporateCard } = params
  const total = sumItems(items)
  const request = isRequestSource(source) ? source : null
  const requesterSig = request
    ? params.settlements.find((s) => s.requestIds.includes(request.id))?.requestedBySignature
    : (source as Settlement).requestedBySignature
  const itemRows = items
    .map((item, i) => {
      const transport = transportCells(item, params.perKmRate)
      return `
              <tr>
                <td>${i + 1}</td>
                <td>${item.budgetCode}<br/><span class="small-text">${t(`budgetCode.${item.budgetCode}`)}</span></td>
                <td>${escapeHtml(item.description)}</td>
                <td>${transport.info || '-'}</td>
                <td>${transport.cost || '-'}</td>
                <td class="text-right">${formatAmount(item.amount, getItemCurrency(item))}</td>
              </tr>`
    })
    .join('')

  return `
      <div class="page-break">
        <h2>${t('settlement.individualForm')} #${params.formIdx + 1} — ${escapeHtml(source.payee)}</h2>
        <div class="info-grid">
          <div><span class="label">${t('field.payee')}:</span> ${escapeHtml(source.payee)}</div>
          <div><span class="label">${t('field.phone')}:</span> ${escapeHtml(source.phone)}</div>
          <div><span class="label">${t('field.session')}:</span> ${escapeHtml(source.session)}</div>
          ${isCorporateCard ? '' : `<div><span class="label">${t('field.bankAndAccount')}:</span> ${escapeHtml(source.bankName || '')} ${escapeHtml(source.bankAccount || '')}</div>`}
          <div><span class="label">${t('committee.label')}:</span> ${t(`committee.${source.committee}`)}</div>
        </div>

        <table>
          <thead><tr>
            <th>#</th>
            <th>${bilingual('field.budgetCode')}</th>
            <th>${bilingual('field.comments')}</th>
            <th>${bilingual('field.transportType')}</th>
            <th>${bilingual('settlement.transportCost')}</th>
            <th class="text-right">${bilingual('field.totalAmount')}</th>
          </tr></thead>
          <tbody>
            ${itemRows}
            <tr class="total-row">
              <td colspan="5" class="text-right">${t('field.totalAmount')}</td>
              <td class="text-right">${formatTotals(total.krw, total.usd)}</td>
            </tr>
          </tbody>
        </table>

        ${renderSignatureRow({
          marginTop: 20,
          requesterLabel: 'Requested by',
          requesterSignatureHtml: signatureImg(requesterSig, 'requester signature'),
          requesterName: source.payee,
          approverLabel: 'Approved by',
          approverSignatureHtml: signatureImg(source.approvalSignature, 'signature'),
          approverName: source.approvedBy?.name || ''
        })}
      </div>`
}

/**
 * Build the unified Payment/Reimbursement Request Form document:
 * cover (budget code summary + signatures), payee summary (multiple payees),
 * per-request individual forms with their receipts, then optional bank books.
 */
export async function buildBatchSettlementHtml(
  settlements: Settlement[],
  documentNo = '',
  projectName = '',
  perKmRate = DEFAULT_PER_KM_RATE,
  options: PdfExportOptions = { includeBankBooks: true }
): Promise<string> {
  const reportTitle = options.reportTitle || t('settlement.reportTitle')
  const reportSubtitle = options.reportTitle ? options.reportTitle : t('settlement.reportSubtitle')
  const isCorporateCard = settlements.some((s) => s.isCorporateCard)
  const dateStr =
    formatFirestoreDate(settlements[0].createdAt) || new Date().toLocaleDateString('ko-KR')
  const originalRequests = options.originalRequests || []
  const currency: Currency | undefined = batchCurrency(settlements)

  const uniquePayees = [...new Set(settlements.map((s) => s.payee))]
  const needsIndividualForms =
    uniquePayees.length > 1 || uniqueApproverIds(settlements, originalRequests).length > 1
  const payeeDisplay = needsIndividualForms ? 'Multi' : uniquePayees[0]
  const bankDisplay = needsIndividualForms
    ? t('settlement.seeBelow')
    : `${settlements[0].bankName} ${settlements[0].bankAccount}`
  const committeeLabel = [...new Set(settlements.map((s) => s.committee))]
    .map((c) => t(`committee.${c}`))
    .join(' / ')

  const formSources: FormSource[] = originalRequests.length > 0 ? originalRequests : settlements

  // Display size: per-receipt override > project default > 'normal'.
  const receiptsByForm = formSources.map((source, idx): NumberedReceipt[] =>
    source.receipts.map((receipt) => ({
      label: `#${idx + 1} ${source.payee}`,
      receipt,
      displaySize: resolveReceiptDisplaySize(
        source.receiptDisplaySizes,
        receipt.storagePath,
        options.defaultReceiptDisplaySize
      )
    }))
  )
  const flatReceipts = receiptsByForm.flat()
  const [allImages, bankBooks] = await Promise.all([
    preloadReceipts(flatReceipts.map((nr) => nr.receipt)),
    options.includeBankBooks && !isCorporateCard
      ? preloadBankBooks(settlements, originalRequests, options.payeeUsers)
      : Promise.resolve([])
  ])

  let imageOffset = 0
  const imagesByForm: NumberedReceiptImage[][] = receiptsByForm.map((entries) => {
    const images = allImages.slice(imageOffset, imageOffset + entries.length)
    imageOffset += entries.length
    return expandReceiptImages(entries, images)
  })

  const parts: string[] = [
    renderCover({
      reportTitle,
      reportSubtitle,
      projectName,
      documentNo,
      payeeDisplay,
      payeeCountSuffix:
        settlements.length > 1
          ? ` (${t('settlement.payeeCount', { count: uniquePayees.length })})`
          : '',
      bankDisplay: isCorporateCard ? null : bankDisplay,
      dateStr,
      committeeLabel,
      requestCount: new Set(settlements.flatMap((s) => s.requestIds)).size,
      items: settlements.flatMap((s) => s.items),
      needsIndividualForms,
      firstSettlement: settlements[0],
      options
    })
  ]

  if (uniquePayees.length > 1) parts.push(renderPayeeSummary(settlements, isCorporateCard))

  if (needsIndividualForms) {
    formSources.forEach((source, formIdx) => {
      parts.push(
        renderIndividualForm({
          source,
          formIdx,
          items: itemsForCurrency(source.items, currency),
          settlements,
          isCorporateCard,
          perKmRate
        })
      )
      parts.push(
        renderReceiptSection(
          imagesByForm[formIdx],
          `${t('field.receipts')} — ${escapeHtml(source.payee)}`
        )
      )
    })
  } else {
    parts.push(renderReceiptSection(imagesByForm.flat(), t('field.receipts')))
  }

  parts.push(renderBankBookSection(bankBooks))

  return `<!DOCTYPE html>
<html><head>
  <meta charset="utf-8">
  <title>${escapeHtml(reportTitle)} - ${escapeHtml(payeeDisplay)}</title>
  <style>${buildPdfStyles()}</style>
</head><body>
  ${parts.join('')}
</body></html>`
}

/**
 * Must be called synchronously inside the click handler: browsers only allow
 * window.open during a user gesture, and receipt preloading takes seconds.
 */
export function openPrintWindow(loadingMessage: string): Window | null {
  const win = window.open('', '_blank')
  if (!win) return null
  win.document.open()
  win.document.write(loadingDocumentHtml(loadingMessage))
  win.document.close()
  return win
}

/** Fill a window from `openPrintWindow` with the report and print it; closes it on failure. */
export async function exportBatchSettlementPdf(
  printWindow: Window,
  settlements: Settlement[],
  documentNo = '',
  projectName = '',
  perKmRate = DEFAULT_PER_KM_RATE,
  options: PdfExportOptions = { includeBankBooks: true }
): Promise<void> {
  try {
    if (settlements.length === 0) throw new Error('No settlements to export')
    const html = await buildBatchSettlementHtml(
      settlements,
      documentNo,
      projectName,
      perKmRate,
      options
    )
    if (printWindow.closed) return
    printWindow.document.open()
    printWindow.document.write(html)
    printWindow.document.close()
    setTimeout(() => printWindow.print(), 1500)
  } catch (err) {
    printWindow.close()
    throw err
  }
}
