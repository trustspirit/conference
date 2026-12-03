import { httpsCallable } from 'firebase/functions'
import { functions } from '@conference/firebase'

export type DownloadedFile = { data: string; contentType: string; fileName: string }
export type ReceiptDownloadFn = (args: { storagePath: string }) => Promise<{ data: DownloadedFile }>

// `downloadFileV2` loads each file into memory and returns it base64-encoded.
// Firing one call per receipt all at once exhausts the function instance's
// memory / hits timeouts on large selections, so calls are pooled and retried.
export const RECEIPT_DOWNLOAD_CONCURRENCY = 6
const RECEIPT_DOWNLOAD_RETRIES = 2

// Deterministic callable failures: retrying only burns extra invocations.
const NON_RETRYABLE_CODES = new Set([
  'functions/invalid-argument',
  'functions/permission-denied',
  'functions/not-found',
  'functions/unauthenticated'
])

export function createReceiptDownloadFn(): ReceiptDownloadFn {
  return httpsCallable<{ storagePath: string }, DownloadedFile>(functions, 'downloadFileV2')
}

function errorCode(err: unknown): string {
  return err && typeof err === 'object' && 'code' in err
    ? String((err as { code: unknown }).code)
    : ''
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Download one stored file through the callable, retrying transient failures with backoff. */
export async function downloadStoredFile(
  downloadFn: ReceiptDownloadFn,
  storagePath: string,
  retries = RECEIPT_DOWNLOAD_RETRIES,
  backoffMs = 300
): Promise<DownloadedFile> {
  for (let attempt = 0; ; attempt++) {
    try {
      const result = await downloadFn({ storagePath })
      return result.data
    } catch (err) {
      if (NON_RETRYABLE_CODES.has(errorCode(err)) || attempt >= retries) throw err
      await wait(backoffMs * 2 ** attempt)
    }
  }
}

/** Map over `items` with at most `limit` calls in flight; results keep input order. */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i], i)
    }
  }
  const poolSize = Math.min(Math.max(1, limit), items.length)
  await Promise.all(Array.from({ length: poolSize }, worker))
  return results
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}
