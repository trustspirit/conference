import { describe, it, expect, vi } from 'vitest'

vi.mock('@conference/firebase', () => ({ functions: {} }))

import { downloadStoredFile, mapWithConcurrency, base64ToBytes } from './receiptDownload'

describe('mapWithConcurrency', () => {
  it('never runs more than `limit` tasks at once and keeps input order', async () => {
    let inFlight = 0
    let peak = 0
    const results = await mapWithConcurrency([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      inFlight++
      peak = Math.max(peak, inFlight)
      await new Promise((r) => setTimeout(r, 5))
      inFlight--
      return n * 10
    })
    expect(peak).toBe(3)
    expect(results).toEqual([10, 20, 30, 40, 50, 60, 70])
  })

  it('handles an empty list', async () => {
    expect(await mapWithConcurrency([], 6, async () => 1)).toEqual([])
  })
})

describe('downloadStoredFile', () => {
  const ok = { data: { data: 'AA==', contentType: 'image/png', fileName: 'a.png' } }

  it('retries transient failures', async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error('internal')).mockResolvedValueOnce(ok)
    await expect(downloadStoredFile(fn, 'p', 2, 0)).resolves.toEqual(ok.data)
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('fails fast on deterministic errors', async () => {
    const fn = vi.fn().mockRejectedValue({ code: 'functions/permission-denied' })
    await expect(downloadStoredFile(fn, 'p', 2, 0)).rejects.toEqual({
      code: 'functions/permission-denied'
    })
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('gives up after the retry budget', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('internal'))
    await expect(downloadStoredFile(fn, 'p', 2, 0)).rejects.toThrow('internal')
    expect(fn).toHaveBeenCalledTimes(3)
  })
})

describe('base64ToBytes', () => {
  it('decodes base64', () => {
    expect([...base64ToBytes('AQID')]).toEqual([1, 2, 3])
  })
})
