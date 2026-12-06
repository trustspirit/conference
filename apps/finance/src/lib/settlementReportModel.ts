import type { AppUser, PaymentRequest, RequestItem, Settlement } from '../types'
import { getItemCurrency, sumByCurrency } from './currency'

// Shared by the settlement report screen and its PDF so the two always show the same data.

export function budgetSummaryByCode(items: RequestItem[]) {
  const summary = new Map<number, { totalKrw: number; totalUsd: number }>()
  for (const item of items) {
    const entry = summary.get(item.budgetCode) || { totalKrw: 0, totalUsd: 0 }
    if (getItemCurrency(item) === 'USD') entry.totalUsd += item.amount
    else entry.totalKrw += item.amount
    summary.set(item.budgetCode, entry)
  }
  return summary
}

export function reportTotals(settlements: Settlement[]) {
  return sumByCurrency(settlements.flatMap((s) => s.items))
}

function uniqueApproverIds(settlements: Settlement[], originalRequests: PaymentRequest[]) {
  if (settlements.some((s) => s.approvers?.length)) {
    return [...new Set(settlements.flatMap((s) => s.approvers?.map((a) => a.uid) || []))]
  }
  const source = originalRequests.length > 0 ? originalRequests : settlements
  return [...new Set(source.map((r) => r.approvedBy?.uid).filter(Boolean))]
}

/**
 * Mirrors SettlementPage's payeeKey: requester plus bank account (vendors by account alone),
 * so namesakes stay apart. The payee name stands in when the source request is not loaded.
 */
function payeeIdentity(s: Settlement, originalRequests: PaymentRequest[]) {
  const req = originalRequests.find((r) => s.requestIds.includes(r.id))
  const who = !req ? s.payee : req.isVendorRequest ? 'vendor' : req.requestedBy.uid
  return `${who}|${s.bankName ?? ''}|${s.bankAccount ?? ''}`
}

/** One display name per distinct payee. */
export function uniquePayees(settlements: Settlement[], originalRequests: PaymentRequest[]) {
  const names = new Map<string, string>()
  for (const s of settlements) {
    const key = payeeIdentity(s, originalRequests)
    if (!names.has(key)) names.set(key, s.payee)
  }
  return [...names.values()]
}

/** One combined form only works for a single payee approved by a single approver. */
export function needsIndividualForms(
  settlements: Settlement[],
  originalRequests: PaymentRequest[]
) {
  return (
    uniquePayees(settlements, originalRequests).length > 1 ||
    uniqueApproverIds(settlements, originalRequests).length > 1
  )
}

/**
 * One bank book per payee account. Vendor requests use the vendor's copy, never the
 * requester's; otherwise the settlement-time snapshot, then the requester's profile.
 */
export function collectBankBooks(
  settlements: Settlement[],
  originalRequests: PaymentRequest[],
  payeeUsers: Map<string, AppUser> | undefined
) {
  const seen = new Set<string>()
  const entries: { key: string; payee: string; url: string }[] = []
  for (const s of settlements) {
    const key = `${s.payee}-${s.bankAccount}`
    if (seen.has(key)) continue
    seen.add(key)
    const req = originalRequests.find((r) => s.requestIds.includes(r.id))
    let url: string | undefined
    if (req?.isVendorRequest) {
      url = req.vendorBankBookUrl || s.bankBookUrl
    } else {
      const profile = req ? payeeUsers?.get(req.requestedBy.uid) : undefined
      url = s.bankBookUrl || profile?.bankBookUrl || profile?.bankBookDriveUrl
    }
    if (url) entries.push({ key, payee: s.payee, url })
  }
  return entries
}
