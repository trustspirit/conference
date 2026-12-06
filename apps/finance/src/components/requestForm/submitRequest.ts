import { httpsCallable } from 'firebase/functions'
import { functions } from '@conference/firebase'
import type { AppUser, Committee, Receipt, RequestItem } from '../../types'
import type { NewRequest } from '../../lib/splitRequestByCurrency'
import { fileToBase64 } from '../../lib/utils'
import { sumByCurrency } from '../../lib/currency'
import { captureAndUploadRouteMaps } from '../../lib/captureRouteMap'
import { remapRoutePaths } from '../../lib/routePaths'
import { isValidItem, type RequesterValues } from './requestFormModel'
import { batchByBase64Length } from '../../lib/receiptBatches'

type UploadReceipts = (args: {
  files: { name: string; data: string }[]
  committee: Committee
  projectId: string
}) => Promise<Receipt[]>

export async function uploadReceiptFiles(
  uploadReceipts: UploadReceipts,
  files: File[],
  committee: Committee,
  projectId: string
): Promise<Receipt[]> {
  const fileData = await Promise.all(
    files.map(async (f) => ({ name: f.name, data: await fileToBase64(f) }))
  )
  // Sequential batches: all receipts in one request can exceed the callable size limit.
  const receipts: Receipt[] = []
  try {
    for (const batch of batchByBase64Length(fileData)) {
      receipts.push(...(await uploadReceipts({ files: batch, committee, projectId })))
    }
  } catch (err) {
    await discardReceiptUploads(receipts.map((r) => r.storagePath))
    throw err
  }
  return receipts
}

/** Best effort: removes receipts this submission uploaded but never attached to a request. */
export async function discardReceiptUploads(paths: string[]): Promise<void> {
  if (paths.length === 0) return
  try {
    await httpsCallable(functions, 'discardReceiptUploads')({ paths })
  } catch (err) {
    console.warn('[discardReceiptUploads] failed', err)
  }
}

/**
 * Uploads a route map for every car-transport row that has both coordinates.
 * `routePaths` is keyed by the row index of the unfiltered `items` list.
 */
export async function attachRouteMaps(
  items: RequestItem[],
  routePaths: Map<number, number[]>,
  committee: Committee,
  projectId: string
): Promise<{ items: RequestItem[]; failedCount: number }> {
  const validItems = items.filter(isValidItem)
  const hasCarTransport = validItems.some(
    (item) =>
      item.transportDetail?.transportType === 'car' &&
      item.transportDetail.departureCoord &&
      item.transportDetail.destinationCoord
  )
  if (!hasCarTransport) return { items: validItems, failedCount: 0 }
  return captureAndUploadRouteMaps(
    validItems,
    remapRoutePaths(items, routePaths, isValidItem),
    committee,
    projectId
  )
}

async function uploadBankBook(
  callableName: 'uploadVendorBankBook' | 'uploadBankBookV2',
  file: File
): Promise<{ storagePath: string; url: string }> {
  const data = await fileToBase64(file)
  const upload = httpsCallable<
    { file: { name: string; data: string } },
    { fileName: string; storagePath: string; url: string }
  >(functions, callableName)
  const result = await upload({ file: { name: file.name, data } })
  return { storagePath: result.data.storagePath, url: result.data.url }
}

export const uploadVendorBankBook = (file: File) => uploadBankBook('uploadVendorBankBook', file)

/**
 * Profile fields the requester typed differently on this form, plus a bank book
 * or signature supplied inline, so the next request is prefilled.
 */
export async function collectProfileUpdates({
  appUser,
  values,
  isCorporateCard,
  inlineBankBookFile,
  inlineSignature
}: {
  appUser: AppUser
  values: RequesterValues
  isCorporateCard: boolean
  inlineBankBookFile: File | null
  inlineSignature: string
}): Promise<Record<string, string>> {
  const updates: Record<string, string> = {}
  if (values.phone.trim() !== (appUser.phone || '')) updates.phone = values.phone.trim()
  if (!isCorporateCard) {
    if (values.bankName.trim() !== (appUser.bankName || ''))
      updates.bankName = values.bankName.trim()
    if (values.bankAccount.trim() !== (appUser.bankAccount || ''))
      updates.bankAccount = values.bankAccount.trim()
  }
  if (inlineBankBookFile) {
    const uploaded = await uploadBankBook('uploadBankBookV2', inlineBankBookFile)
    updates.bankBookPath = uploaded.storagePath
    updates.bankBookUrl = uploaded.url
    updates.bankBookImage = ''
  }
  if (inlineSignature && !appUser.signature) updates.signature = inlineSignature
  return updates
}

export function buildRequestPayload({
  projectId,
  values,
  session,
  items,
  receipts,
  requester,
  appUser,
  inlineSignature,
  comments,
  originalRequestId,
  isVendorRequest,
  isCorporateCard,
  vendorBankBook
}: {
  projectId: string
  values: RequesterValues
  session: string
  items: RequestItem[]
  receipts: Receipt[]
  requester: { uid: string; email: string | null }
  appUser: AppUser
  inlineSignature: string
  comments: string
  originalRequestId: string | null
  isVendorRequest: boolean
  isCorporateCard: boolean
  vendorBankBook: { path?: string; url?: string }
}): NewRequest {
  const totals = sumByCurrency(items)
  return {
    projectId,
    status: 'pending',
    payee: values.payee,
    phone: values.phone,
    bankName: values.bankName,
    bankAccount: values.bankAccount,
    date: values.date,
    session,
    committee: values.committee,
    items,
    totalAmount: totals.krw,
    ...(totals.usd > 0 ? { totalAmountUsd: totals.usd } : {}),
    receipts,
    requestedBy: {
      uid: requester.uid,
      name: appUser.displayName || appUser.name,
      email: requester.email ?? ''
    },
    requestedBySignature: isVendorRequest
      ? appUser.signature || null
      : inlineSignature || appUser.signature || null,
    reviewedBy: null,
    reviewedAt: null,
    approvedBy: null,
    approvalSignature: null,
    approvedAt: null,
    rejectionReason: null,
    originalRequestId,
    comments,
    ...(isVendorRequest
      ? {
          isVendorRequest: true,
          vendorBankBookPath: vendorBankBook.path,
          vendorBankBookUrl: vendorBankBook.url
        }
      : {}),
    ...(isCorporateCard ? { isCorporateCard: true } : {})
  }
}
