import type { RequestItem } from '../types'
import i18n from './i18n'
import { calcCarTransportAmount } from '../components/ItemRow'
import { formatAmount } from './currency'
import type { NumberedReceiptImage } from './pdfReceipts'

export const t = (key: string, opts?: Record<string, unknown>) => i18n.t(key, opts)
export const tEn = i18n.getFixedT('en')

/** Korean label with the English one in gray, for bilingual PDF headers. */
export function bilingual(key: string) {
  const ko = t(key)
  const en = tEn(key)
  if (!en || ko === en) return ko
  return `${ko} <span style="color:#999; font-weight:400;">${en}</span>`
}

export function escapeHtml(str: string) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * `<img>` tag for a stored signature, or '' when there is nothing safe to render.
 * Signatures are user-written strings (request and user docs), so the value must
 * be an image data URI and is escaped before it reaches the print document.
 */
export function signatureImg(signature: string | null | undefined, alt: string): string {
  if (typeof signature !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(signature)) {
    return ''
  }
  return `<img src="${escapeHtml(signature)}" alt="${escapeHtml(alt)}" style="max-height:50px;" />`
}

export function buildPdfStyles() {
  return `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Malgun Gothic', sans-serif; font-size: 12px; color: #333; padding: 15mm; }
    h1 { font-size: 18px; text-align: center; margin-bottom: 4px; }
    h2 { font-size: 14px; margin-bottom: 12px; }
    .subtitle { text-align: center; color: #666; font-size: 11px; margin-bottom: 20px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 20px; margin-bottom: 20px; font-size: 12px; }
    .info-grid .label { color: #666; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 10px; }
    th, td { border: 1px solid #ddd; padding: 4px 6px; text-align: left; }
    th { background: #f5f5f5; font-weight: 600; }
    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .total-row { font-weight: 700; background: #f9f9f9; }
    .page-break { page-break-before: always; }
    .receipt-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .receipt-card { border: 1px solid #ddd; border-radius: 4px; overflow: hidden; break-inside: avoid; position: relative; }
    .receipt-card img { width: 100%; max-height: 350px; object-fit: contain; background: #f9f9f9; display: block; }
    .receipt-name { font-size: 9px; color: #666; padding: 4px 6px; background: #f5f5f5; border-top: 1px solid #eee; }
    .receipt-fail { padding: 30px 10px; text-align: center; background: #f9f9f9; color: #999; font-size: 11px; }
    .receipt-number { position: absolute; top: 4px; left: 4px; background: #333; color: #fff; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 3px; z-index: 1; }
    /* "Large" receipts (business registrations, contracts) take a full A4 page so the
       text stays legible. The .large-page wrapper owns the page break so we never
       double up page-break-before + page-break-after. */
    .receipt-card-large { border: 1px solid #ddd; border-radius: 4px; overflow: hidden; break-inside: avoid; position: relative; }
    .receipt-card-large img { width: 100%; max-height: 240mm; object-fit: contain; background: #f9f9f9; display: block; }
    .large-page { page-break-before: always; }
    .bankbook-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .bankbook-card { border: 1px solid #ddd; border-radius: 4px; overflow: hidden; break-inside: avoid; }
    .bankbook-card img { width: 100%; max-height: 300px; object-fit: contain; background: #f9f9f9; display: block; }
    .bankbook-label { font-size: 10px; color: #666; padding: 4px 8px; background: #f5f5f5; border-top: 1px solid #eee; }
    .small-text { font-size: 9px; color: #888; }
    @media print { body { padding: 10mm; } }
  `
}

/** Transport description and car-cost breakdown cells for one item ('' when not transport). */
export function transportCells(item: RequestItem, perKmRate: number) {
  const d = item.transportDetail
  if (!d) return { info: '', cost: '' }
  const typeLabel = d.transportType === 'car' ? t('field.transportCar') : t('field.transportPublic')
  const tripLabel = d.tripType === 'round' ? t('field.tripRound') : t('field.tripOneWay')
  const info = `${escapeHtml(d.departure)}→${escapeHtml(d.destination)}<br/>${typeLabel} (${tripLabel})`
  if (d.transportType !== 'car' || !d.distanceKm) return { info, cost: '' }

  const amount = calcCarTransportAmount(d, perKmRate)
  let cost = `${d.distanceKm}km × ${formatAmount(perKmRate, 'KRW')} × ${d.tripType === 'round' ? '2' : '1'}<br/>= ${formatAmount(amount, 'KRW')}`
  if (d.routeMapImage?.url) {
    cost += `<br/><img src="${escapeHtml(d.routeMapImage.url)}" style="max-width:200px; max-height:120px; margin-top:4px; border:1px solid #ddd; border-radius:3px;" onerror="this.style.display='none'" />`
  }
  return { info, cost }
}

function renderReceiptCards(items: NumberedReceiptImage[], size: 'normal' | 'large'): string {
  const cls = size === 'large' ? 'receipt-card-large' : 'receipt-card'
  return items
    .map(({ nr, img }) => {
      const body = img.dataUrl
        ? `<img src="${escapeHtml(img.dataUrl)}" />`
        : `<div class="receipt-fail">Failed to load</div>`
      const card = `<div class="${cls}">
            <div class="receipt-number">${escapeHtml(nr.label)}</div>
            ${body}
            <p class="receipt-name">${escapeHtml(img.fileName)}</p>
          </div>`
      return size === 'large' ? `<div class="large-page">${card}</div>` : card
    })
    .join('')
}

/** Normal receipts share one grid page; each large receipt gets its own page. */
export function renderReceiptSection(images: NumberedReceiptImage[], heading: string): string {
  if (images.length === 0) return ''
  const large = images.filter((i) => i.nr.displaySize === 'large')
  const normal = images.filter((i) => i.nr.displaySize !== 'large')
  let html = ''
  if (normal.length > 0) {
    html += `
    <div class="page-break">
      <h2>${heading}</h2>
      <div class="receipt-grid">${renderReceiptCards(normal, 'normal')}</div>
    </div>`
  }
  // No outer .page-break around large cards: each .large-page already breaks.
  if (large.length > 0) html += renderReceiptCards(large, 'large')
  return html
}

export function renderSignatureRow(params: {
  requesterLabel: string
  requesterSignatureHtml: string
  requesterName: string
  approverLabel: string
  approverSignatureHtml: string
  approverName: string
  marginTop: number
}): string {
  const nameOrBlank = (name: string) => (name ? escapeHtml(name) : '&nbsp;')
  return `
  <div style="margin-top:${params.marginTop}px; display:flex; justify-content:space-between; align-items:flex-end;">
    <div style="flex:1;">
      <p style="font-size:10px; color:#666; margin-bottom:4px;">${params.requesterLabel}</p>
      ${params.requesterSignatureHtml}
      <div style="border-top:1px solid #ccc; width:200px; margin-top:4px; padding-top:2px; font-size:10px;">${nameOrBlank(params.requesterName)}</div>
    </div>
    <div style="flex:1; text-align:center;">
      <p style="font-size:10px; color:#666; margin-bottom:4px;">${params.approverLabel}</p>
      ${params.approverSignatureHtml}
      <div style="border-top:1px solid #ccc; width:200px; margin:4px auto 0; padding-top:2px; font-size:10px;">${nameOrBlank(params.approverName)}</div>
    </div>
  </div>`
}

export function renderBankBookSection(bankBooks: { payee: string; dataUrl: string }[]): string {
  if (bankBooks.length === 0) return ''
  return `
    <div class="page-break">
      <h2>${t('field.bankBook')}</h2>
      <div class="bankbook-grid">
        ${bankBooks
          .map(
            (bb) => `
          <div class="bankbook-card">
            <img src="${escapeHtml(bb.dataUrl)}" />
            <p class="bankbook-label">${escapeHtml(bb.payee)}</p>
          </div>`
          )
          .join('')}
      </div>
    </div>`
}

/** Shown in the print window while receipts are downloaded and rendered. */
export function loadingDocumentHtml(message: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(message)}</title>
  <style>body{font-family:-apple-system,BlinkMacSystemFont,'Malgun Gothic',sans-serif;color:#555;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;font-size:14px;}</style>
  </head><body><p>${escapeHtml(message)}</p></body></html>`
}
