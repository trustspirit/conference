import type { RequestItem } from '../types'

/**
 * Route paths are keyed by the row index of the form's item list. Whenever rows
 * are dropped (a row is removed, or blank rows are filtered out before submit)
 * the keys must follow the surviving rows, otherwise a route is drawn for the
 * wrong item. Returns a new map keyed by each kept row's position among the kept rows.
 */
export function remapRoutePaths<T>(
  items: T[],
  routePaths: Map<number, number[]>,
  keep: (item: T, index: number) => boolean
): Map<number, number[]> {
  const remapped = new Map<number, number[]>()
  let nextIndex = 0
  items.forEach((item, index) => {
    if (!keep(item, index)) return
    const path = routePaths.get(index)
    if (path) remapped.set(nextIndex, path)
    nextIndex++
  })
  return remapped
}

function routeKey(item: RequestItem): string | null {
  const detail = item.transportDetail
  return detail ? `${detail.departure}\u0000${detail.destination}` : null
}

/**
 * Route map files of the original request that a resubmission no longer needs:
 * the new items neither reference the file nor still contain that route.
 * Matching is by route rather than by row index, since rows can be added,
 * removed or reordered while editing.
 */
export function staleRouteMapPaths(
  originalItems: RequestItem[],
  finalItems: RequestItem[]
): string[] {
  const usedPaths = new Set<string>()
  const keptRoutes = new Set<string>()
  for (const item of finalItems) {
    const path = item.transportDetail?.routeMapImage?.storagePath
    if (path) usedPaths.add(path)
    const key = routeKey(item)
    if (key) keptRoutes.add(key)
  }

  const stale: string[] = []
  for (const item of originalItems) {
    const path = item.transportDetail?.routeMapImage?.storagePath
    if (!path || usedPaths.has(path)) continue
    const key = routeKey(item)
    if (key && keptRoutes.has(key)) continue
    stale.push(path)
  }
  return stale
}
