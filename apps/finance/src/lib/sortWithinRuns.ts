/**
 * Sorts by `compare` only inside adjacent runs of equal `key`, keeping the order of the runs.
 * Stable, so a run's ties keep their incoming order.
 */
export function sortWithinRuns<T>(
  items: readonly T[],
  key: (item: T) => string,
  compare: (a: T, b: T) => number
): T[] {
  const result: T[] = []
  let start = 0
  for (let i = 1; i <= items.length; i++) {
    if (i === items.length || key(items[i]) !== key(items[start])) {
      result.push(...items.slice(start, i).sort(compare))
      start = i
    }
  }
  return result
}
