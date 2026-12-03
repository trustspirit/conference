import { useRef, useState } from 'react'
import type { RequestItem } from '../../types'
import { remapRoutePaths } from '../../lib/routePaths'
import { MAX_ITEMS, emptyItem } from './requestFormModel'

export type ItemUpdate = RequestItem | ((prev: RequestItem) => RequestItem)

export function useRequestItems(initialItems: () => RequestItem[]) {
  const [items, setItems] = useState<RequestItem[]>(() => {
    const initial = initialItems()
    return initial.length > 0 ? initial : [emptyItem()]
  })
  /** Kakao route polylines keyed by row index; read when the route map images are drawn. */
  const routePathsRef = useRef(new Map<number, number[]>())

  // Functional update: async row updates (distance lookup) and edits to other
  // rows must not overwrite each other through a stale `items` snapshot.
  const updateItem = (index: number, update: ItemUpdate) => {
    setItems((prev) => {
      const next = [...prev]
      next[index] = typeof update === 'function' ? update(prev[index]) : update
      return next
    })
  }

  const removeItem = (index: number) => {
    const next = items.filter((_, i) => i !== index)
    routePathsRef.current = remapRoutePaths(items, routePathsRef.current, (_, i) => i !== index)
    setItems(next.length > 0 ? next : [emptyItem()])
  }

  const addItem = () => {
    if (items.length < MAX_ITEMS) setItems([...items, emptyItem()])
  }

  const setRoutePath = (index: number, path: number[] | undefined) => {
    if (path) routePathsRef.current.set(index, path)
    else routePathsRef.current.delete(index)
  }

  const resetItems = () => {
    routePathsRef.current = new Map()
    setItems([emptyItem()])
  }

  return { items, updateItem, removeItem, addItem, setRoutePath, resetItems, routePathsRef }
}
