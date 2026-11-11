import { describe, it, expect } from 'vitest'
import { remapRoutePaths, staleRouteMapPaths } from './routePaths'
import type { RequestItem } from '../types'

describe('remapRoutePaths', () => {
  const pathA = [127.0, 37.5, 127.1, 37.6]
  const pathB = [128.0, 35.1, 128.2, 35.3]

  it('follows rows when an earlier row is dropped', () => {
    const paths = new Map([
      [1, pathA],
      [2, pathB]
    ])
    const result = remapRoutePaths(['blank', 'carA', 'carB'], paths, (item) => item !== 'blank')
    expect([...result.entries()]).toEqual([
      [0, pathA],
      [1, pathB]
    ])
  })

  it('drops the path of a removed row and shifts the ones after it', () => {
    const paths = new Map([
      [0, pathA],
      [2, pathB]
    ])
    const result = remapRoutePaths(['a', 'b', 'c'], paths, (_, index) => index !== 0)
    expect([...result.entries()]).toEqual([[1, pathB]])
  })

  it('is the identity when every row is kept', () => {
    const paths = new Map([[1, pathA]])
    expect([...remapRoutePaths(['a', 'b'], paths, () => true).entries()]).toEqual([[1, pathA]])
  })
})

describe('staleRouteMapPaths', () => {
  const car = (departure: string, destination: string, storagePath?: string): RequestItem =>
    ({
      description: 'trip',
      budgetCode: 5100,
      amount: 1000,
      transportDetail: {
        transportType: 'car',
        departure,
        destination,
        ...(storagePath ? { routeMapImage: { storagePath, url: `https://x/${storagePath}` } } : {})
      }
    }) as RequestItem
  const plain: RequestItem = { description: 'snack', budgetCode: 5200, amount: 500 }

  it('returns the map of a route that was removed or changed', () => {
    const original = [car('Seoul', 'Busan', 'routemaps/p/ops/1.png'), plain]
    expect(staleRouteMapPaths(original, [plain])).toEqual(['routemaps/p/ops/1.png'])
    expect(
      staleRouteMapPaths(original, [car('Seoul', 'Daegu', 'routemaps/p/ops/2.png'), plain])
    ).toEqual(['routemaps/p/ops/1.png'])
  })

  it('keeps the map of a route that is still in the resubmission', () => {
    const original = [plain, car('Seoul', 'Busan', 'routemaps/p/ops/1.png')]
    // same route, re-captured into a new file and moved to another row
    const final = [car('Seoul', 'Busan', 'routemaps/p/ops/2.png'), plain]
    expect(staleRouteMapPaths(original, final)).toEqual([])
  })

  it('never returns a file the resubmission still references', () => {
    const original = [car('Seoul', 'Busan', 'routemaps/p/ops/1.png')]
    const final = [car('Incheon', 'Busan', 'routemaps/p/ops/1.png')]
    expect(staleRouteMapPaths(original, final)).toEqual([])
  })
})
