import * as pdfjsLib from 'pdfjs-dist'
import type { Receipt, ReceiptDisplaySize } from '../types'
import {
  RECEIPT_DOWNLOAD_CONCURRENCY,
  base64ToBytes,
  createReceiptDownloadFn,
  downloadStoredFile,
  mapWithConcurrency,
  type ReceiptDownloadFn
} from './receiptDownload'

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.mjs',
  import.meta.url
).toString()

/**
 * Render EVERY page of a PDF to a PNG data URL. A multi-page receipt (e.g. a
 * scanned invoice + terms) must attach all pages; an empty array signals a
 * failed/empty document so callers can show a fallback.
 */
async function pdfToImageDataUrls(data: ArrayBuffer | Uint8Array): Promise<string[]> {
  try {
    const pdf = await pdfjsLib.getDocument({ data }).promise
    const urls: string[] = []
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum)
      const viewport = page.getViewport({ scale: 2 })
      const canvas = document.createElement('canvas')
      canvas.width = viewport.width
      canvas.height = viewport.height
      const ctx = canvas.getContext('2d')
      if (ctx) {
        await page.render({ canvas, canvasContext: ctx, viewport }).promise
        urls.push(canvas.toDataURL('image/png'))
      }
      // Release the backing store right away; large scans otherwise pile up in memory.
      canvas.width = 0
      canvas.height = 0
    }
    return urls
  } catch (err) {
    console.error('pdfToImageDataUrls failed:', err)
    return []
  }
}

/** Fetch a URL (image or PDF) as data URLs: one per PDF page, empty on failure. */
export async function preloadImageUrl(url: string): Promise<string[]> {
  try {
    const res = await fetch(url)
    if (!res.ok) return []
    const blob = await res.blob()
    const isPdf =
      blob.type === 'application/pdf' || decodeURIComponent(url).toLowerCase().includes('.pdf')
    if (isPdf) return await pdfToImageDataUrls(await blob.arrayBuffer())
    return await new Promise<string[]>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve([reader.result as string])
      reader.onerror = () => resolve([])
      reader.readAsDataURL(blob)
    })
  } catch (err) {
    console.error('preloadImageUrl failed:', err)
    return []
  }
}

/** `dataUrls` always has length ≥ 1; a `null` entry renders as a "Failed to load" card. */
export type PreloadedReceipt = { fileName: string; dataUrls: (string | null)[] }

async function preloadOneReceipt(
  downloadFn: ReceiptDownloadFn,
  r: Receipt
): Promise<PreloadedReceipt> {
  if (!r.storagePath) return { fileName: r.fileName, dataUrls: [null] }
  try {
    const { data, contentType } = await downloadStoredFile(downloadFn, r.storagePath)
    const isPdf = r.fileName.toLowerCase().endsWith('.pdf') || contentType === 'application/pdf'
    if (!isPdf) return { fileName: r.fileName, dataUrls: [`data:${contentType};base64,${data}`] }
    const pages = await pdfToImageDataUrls(base64ToBytes(data))
    return { fileName: r.fileName, dataUrls: pages.length > 0 ? pages : [null] }
  } catch (err) {
    console.error(`Failed to preload receipt "${r.fileName}":`, err)
    return { fileName: r.fileName, dataUrls: [null] }
  }
}

export function preloadReceipts(receipts: Receipt[]): Promise<PreloadedReceipt[]> {
  const downloadFn = createReceiptDownloadFn()
  return mapWithConcurrency(receipts, RECEIPT_DOWNLOAD_CONCURRENCY, (r) =>
    preloadOneReceipt(downloadFn, r)
  )
}

export type NumberedReceipt = { label: string; receipt: Receipt; displaySize?: ReceiptDisplaySize }

export type NumberedReceiptImage = {
  nr: NumberedReceipt
  img: { fileName: string; dataUrl: string | null }
}

/**
 * Expand a form's receipt entries into per-page numbered images. The receipt
 * number badge (`nr.label`) is kept on every page of the same receipt; a
 * multi-page receipt gets a `(page/total)` filename suffix.
 *
 * `entries` and `images` are index-aligned (both derived from the same receipt list).
 */
export function expandReceiptImages(
  entries: NumberedReceipt[],
  images: PreloadedReceipt[]
): NumberedReceiptImage[] {
  const out: NumberedReceiptImage[] = []
  entries.forEach((nr, i) => {
    const img = images[i]
    const pages = img && img.dataUrls.length > 0 ? img.dataUrls : [null]
    const fileName = img?.fileName ?? nr.receipt.fileName
    const multiPage = pages.length > 1
    pages.forEach((pageUrl, pageIdx) => {
      out.push({
        nr,
        img: {
          fileName: multiPage ? `${fileName} (${pageIdx + 1}/${pages.length})` : fileName,
          dataUrl: pageUrl
        }
      })
    })
  })
  return out
}
