import { describe, it, expect } from 'vitest'
import { isOwnBankBookPath, routeMapPathsOf, purgeablePathsOf } from './storagePaths'

describe('isOwnBankBookPath', () => {
  it('accepts a file in the caller bankbook folder', () => {
    expect(isOwnBankBookPath('u1', 'bankbook/u1/1700_book.png')).toBe(true)
  })

  it('rejects another user folder, other prefixes and traversal', () => {
    expect(isOwnBankBookPath('u1', 'bankbook/u2/1700_book.png')).toBe(false)
    expect(isOwnBankBookPath('u1', 'bankbook/u10/1700_book.png')).toBe(false)
    expect(isOwnBankBookPath('u1', 'receipts/p1/operations/1_a.pdf')).toBe(false)
    expect(isOwnBankBookPath('u1', 'vendor-bankbook/u1/1_a.pdf')).toBe(false)
    expect(isOwnBankBookPath('u1', 'bankbook/u1/../u2/1_a.pdf')).toBe(false)
    expect(isOwnBankBookPath('u1', '/bankbook/u1/1_a.pdf')).toBe(false)
  })

  it('rejects non-string and empty values', () => {
    expect(isOwnBankBookPath('u1', '')).toBe(false)
    expect(isOwnBankBookPath('u1', undefined)).toBe(false)
    expect(isOwnBankBookPath('u1', { path: 'bankbook/u1/x' })).toBe(false)
    expect(isOwnBankBookPath('', 'bankbook//x')).toBe(false)
  })
})

describe('routeMapPathsOf', () => {
  it('collects only routemaps/ paths', () => {
    const items = [
      {
        transportDetail: { routeMapImage: { storagePath: 'routemaps/p1/operations/1_route.png' } }
      },
      { transportDetail: { routeMapImage: { storagePath: 'receipts/p1/operations/1_a.pdf' } } },
      { transportDetail: { routeMapImage: null } },
      { transportDetail: null },
      {}
    ]
    expect(routeMapPathsOf(items)).toEqual(['routemaps/p1/operations/1_route.png'])
  })

  it('handles a missing item list', () => {
    expect(routeMapPathsOf(undefined)).toEqual([])
  })
})

describe('purgeablePathsOf', () => {
  it('keeps files under the project and the requester vendor folder', () => {
    const paths = purgeablePathsOf('p1', {
      requestedBy: { uid: 'u1' },
      receipts: [{ storagePath: 'receipts/p1/operations/1_a.pdf' }],
      items: [
        {
          transportDetail: { routeMapImage: { storagePath: 'routemaps/p1/operations/1_route.png' } }
        }
      ],
      vendorBankBookPath: 'vendor-bankbook/u1/1_book.png'
    })
    expect(paths).toEqual([
      'receipts/p1/operations/1_a.pdf',
      'routemaps/p1/operations/1_route.png',
      'vendor-bankbook/u1/1_book.png'
    ])
  })

  it('drops paths pointing at other projects or other users', () => {
    const paths = purgeablePathsOf('p1', {
      requestedBy: { uid: 'u1' },
      receipts: [
        { storagePath: 'receipts/p2/operations/1_a.pdf' },
        { storagePath: 'receipts/p10/operations/1_a.pdf' },
        { storagePath: 'bankbook/u2/1_book.png' },
        { storagePath: 'receipts/p1/../p2/1_a.pdf' },
        {}
      ],
      items: [
        {
          transportDetail: { routeMapImage: { storagePath: 'routemaps/p2/operations/1_route.png' } }
        }
      ],
      vendorBankBookPath: 'vendor-bankbook/u2/1_book.png'
    })
    expect(paths).toEqual([])
  })

  it('returns nothing for an unusable project id', () => {
    expect(purgeablePathsOf('', { receipts: [{ storagePath: 'receipts//x' }] })).toEqual([])
    expect(purgeablePathsOf('a/b', { receipts: [{ storagePath: 'receipts/a/b/x' }] })).toEqual([])
  })
})
