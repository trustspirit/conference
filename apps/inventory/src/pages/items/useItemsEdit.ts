import { useRef, useState, useCallback, useMemo, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from 'trust-ui-react'
import { doc, collection, Timestamp, writeBatch, runTransaction } from 'firebase/firestore'
import { db } from '@conference/firebase'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../contexts/AuthContext'
import { useProject } from '../../contexts/ProjectContext'
import {
  useDeleteItem,
  useBulkCreateItems,
  fetchAllFilteredItems,
  BATCH_LIMIT
} from '../../hooks/queries/useItems'
import { INVENTORY_ITEMS_COLLECTION } from '../../collections'
import { parseCsv, quoteCsvField } from '../../lib/csv'
import type { InventoryItem } from '../../types'
import type { EditRow, SortKey, SortDir } from './types'

const EDITABLE_FIELDS = ['name', 'stock', 'location'] as const

interface EditFilters {
  search: string
  locationFilter: string
  sortKey: SortKey
  sortDir: SortDir
}

export function useItemsEdit(items: InventoryItem[], filters: EditFilters) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { appUser } = useAuth()
  const { currentProject } = useProject()
  const queryClient = useQueryClient()
  const deleteItem = useDeleteItem()
  const bulkCreate = useBulkCreateItems()
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Edit state
  const [editing, setEditing] = useState(false)
  const [editRows, setEditRows] = useState<EditRow[]>([])
  const [editOriginalItems, setEditOriginalItems] = useState<InventoryItem[]>([])
  const [isLoadingEdit, setIsLoadingEdit] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [editSearch, setEditSearch] = useState('')

  // Clean up when exiting edit mode
  useEffect(() => {
    if (!editing) {
      setEditOriginalItems([])
      setEditSearch('')
    }
  }, [editing])

  // Items used for save comparison
  const referenceItems = editing ? editOriginalItems : items

  const startEditing = useCallback(async () => {
    if (!currentProject) return
    setIsLoadingEdit(true)
    try {
      const allItems = await fetchAllFilteredItems(
        currentProject.id,
        filters.search,
        filters.locationFilter,
        filters.sortKey,
        filters.sortDir
      )
      setEditOriginalItems(allItems)
      setEditRows(
        allItems.map((i) => ({
          id: i.id,
          name: i.name,
          stock: i.stock,
          location: i.location
        }))
      )
      setEditing(true)
    } catch {
      toast({ variant: 'danger', message: t('items.loadFailed') })
    } finally {
      setIsLoadingEdit(false)
    }
  }, [
    currentProject,
    filters.search,
    filters.locationFilter,
    filters.sortKey,
    filters.sortDir,
    toast,
    t
  ])

  const cancelEditing = useCallback(() => {
    setEditing(false)
    setEditRows([])
  }, [])

  const addRow = useCallback(() => {
    setEditRows((prev) => [
      ...prev,
      { id: `new-${Date.now()}`, name: '', stock: 0, location: '', isNew: true }
    ])
  }, [])

  const updateEditRow = useCallback(
    (index: number, field: keyof EditRow, value: string | number) => {
      setEditRows((prev) => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)))
    },
    []
  )

  const removeEditRow = useCallback(
    (index: number) => {
      const row = editRows[index]
      if (!row) return
      if (row.isNew) {
        setEditRows((prev) => prev.filter((_, i) => i !== index))
        return
      }
      if (!confirm(t('items.deleteConfirm'))) return
      deleteItem.mutate(row.id, {
        onSuccess: () => {
          setEditRows((prev) => prev.filter((r) => r.id !== row.id))
          toast({ variant: 'success', message: t('items.itemDeleted') })
        },
        onError: () => toast({ variant: 'danger', message: t('items.deleteFailed') })
      })
    },
    [editRows, deleteItem, t, toast]
  )

  const saveEdits = useCallback(async () => {
    if (!appUser || !currentProject) return
    const editor = { uid: appUser.uid, name: appUser.name, email: appUser.email }
    const originals = new Map(referenceItems.map((i) => [i.id, i]))

    const newRows = editRows.filter((row) => row.isNew && row.name.trim())
    const changedRows = editRows.flatMap((row) => {
      const original = row.isNew ? undefined : originals.get(row.id)
      if (!original) return []
      const fields = EDITABLE_FIELDS.filter((field) => original[field] !== row[field])
      return fields.length > 0 ? [{ row, original, fields }] : []
    })

    const createdRowIds = new Set<string>()
    let conflicts = 0
    try {
      for (let i = 0; i < newRows.length; i += BATCH_LIMIT) {
        const chunk = newRows.slice(i, i + BATCH_LIMIT)
        const batch = writeBatch(db)
        for (const row of chunk) {
          batch.set(doc(collection(db, INVENTORY_ITEMS_COLLECTION)), {
            name: row.name,
            nameLower: row.name.toLowerCase(),
            stock: row.stock,
            location: row.location,
            projectIds: [currentProject.id],
            createdBy: editor,
            lastEditedBy: null,
            lastEditedAt: null,
            createdAt: Timestamp.now()
          })
        }
        await batch.commit()
        chunk.forEach((row) => createdRowIds.add(row.id))
      }

      // The edit grid holds absolute values typed against a snapshot taken when edit mode
      // was opened. Each changed field is re-read inside a transaction and only written if
      // it still holds the snapshot value, so a concurrent change is never overwritten.
      for (let i = 0; i < changedRows.length; i += BATCH_LIMIT) {
        const chunk = changedRows.slice(i, i + BATCH_LIMIT)
        conflicts += await runTransaction(db, async (transaction) => {
          const snaps = await Promise.all(
            chunk.map(({ row }) => transaction.get(doc(db, INVENTORY_ITEMS_COLLECTION, row.id)))
          )
          let skipped = 0
          snaps.forEach((snap, idx) => {
            const { row, original, fields } = chunk[idx]
            if (!snap.exists()) {
              skipped++
              return
            }
            const data = snap.data()
            const current = {
              name: (data.name as string) || '',
              stock: (data.stock as number) || 0,
              location: (data.location as string) || ''
            }
            // A field that already holds the new value was written by an earlier,
            // partially failed save of this same edit session.
            const pending = fields.filter((field) => current[field] !== row[field])
            if (pending.length === 0) return
            if (pending.some((field) => current[field] !== original[field])) {
              skipped++
              return
            }
            const update: Record<string, unknown> = {
              lastEditedBy: editor,
              lastEditedAt: Timestamp.now()
            }
            for (const field of pending) update[field] = row[field]
            if (pending.includes('name')) update.nameLower = row.name.toLowerCase()
            transaction.update(snap.ref, update)
          })
          return skipped
        })
      }

      queryClient.invalidateQueries({ queryKey: ['inventory-items'] })
      if (conflicts > 0) {
        toast({ variant: 'danger', message: t('items.saveConflict', { count: conflicts }) })
      } else {
        toast({ variant: 'success', message: t('items.itemSaved') })
      }
      setEditing(false)
      setEditRows([])
    } catch {
      // Rows already created must not be created again when the user retries the save.
      if (createdRowIds.size > 0) {
        setEditRows((prev) => prev.filter((row) => !createdRowIds.has(row.id)))
        queryClient.invalidateQueries({ queryKey: ['inventory-items'] })
      }
      toast({ variant: 'danger', message: t('items.saveFailed') })
    }
  }, [editRows, referenceItems, appUser, currentProject, queryClient, toast, t])

  const exportCsv = useCallback(async () => {
    if (!currentProject) return
    setIsExporting(true)
    try {
      const allItems = await fetchAllFilteredItems(
        currentProject.id,
        filters.search,
        filters.locationFilter,
        filters.sortKey,
        filters.sortDir
      )
      const header = 'name,stock,location'
      const rows = allItems.map(
        (i) => `${quoteCsvField(i.name)},${i.stock},${quoteCsvField(i.location)}`
      )
      const csv = [header, ...rows].join('\n')
      const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `inventory-${currentProject.name || 'export'}-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(url)
      toast({ variant: 'success', message: t('items.csvExported') })
    } catch {
      toast({ variant: 'danger', message: t('items.exportFailed') })
    } finally {
      setIsExporting(false)
    }
  }, [
    currentProject,
    filters.search,
    filters.locationFilter,
    filters.sortKey,
    filters.sortDir,
    toast,
    t
  ])

  const importCsv = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file || !appUser || !currentProject) return
      const reader = new FileReader()
      reader.onload = (ev) => {
        const rows = parseCsv((ev.target?.result as string) || '')
        if (rows.length < 2) {
          toast({ variant: 'danger', message: t('items.invalidCsv') })
          return
        }
        // First row is the header (name,stock,location).
        const newItems = rows
          .slice(1)
          .map((cells) => ({
            name: (cells[0] || '').trim(),
            stock: parseInt((cells[1] || '').trim(), 10) || 0,
            location: (cells[2] || '').trim(),
            projectIds: [currentProject.id],
            createdBy: { uid: appUser.uid, name: appUser.name, email: appUser.email }
          }))
          .filter((i) => i.name)

        bulkCreate.mutate(newItems, {
          onSuccess: () => toast({ variant: 'success', message: t('items.csvImported') }),
          onError: () => toast({ variant: 'danger', message: t('items.importFailed') })
        })
      }
      reader.onerror = () => toast({ variant: 'danger', message: t('items.importFailed') })
      reader.readAsText(file)
      if (fileInputRef.current) fileInputRef.current.value = ''
    },
    [appUser, currentProject, bulkCreate, toast, t]
  )

  // Edit-mode search match indices
  const editMatchIndices = useMemo(() => {
    if (!editSearch) return []
    const q = editSearch.toLowerCase()
    return editRows.reduce<number[]>((acc, row, i) => {
      if (row.name.toLowerCase().includes(q) || row.location.toLowerCase().includes(q)) {
        acc.push(i)
      }
      return acc
    }, [])
  }, [editSearch, editRows])

  return {
    // State
    editing,
    editRows,
    editSearch,
    setEditSearch,
    editMatchIndices,
    isLoadingEdit,
    isExporting,
    fileInputRef,
    // Actions
    startEditing,
    cancelEditing,
    addRow,
    updateEditRow,
    removeEditRow,
    saveEdits,
    exportCsv,
    importCsv
  }
}
