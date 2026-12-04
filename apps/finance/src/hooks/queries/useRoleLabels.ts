import { useEffect, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { doc, onSnapshot, setDoc } from 'firebase/firestore'
import { db } from '@conference/firebase'
import type { ProjectRole, SystemRole } from '../../types'

export type RoleKey = ProjectRole | Extract<SystemRole, 'super_admin'>

export const ROLE_KEYS: readonly RoleKey[] = [
  'user',
  'finance_ops',
  'finance_prep',
  'approver_ops',
  'approver_prep',
  'session_director',
  'logistic_admin',
  'executive',
  'admin',
  'super_admin'
]

export const ROLE_LABEL_MAX_LENGTH = 20

export type RoleLabelMap = Partial<Record<RoleKey, string>>
export type RoleLabels = { ko?: RoleLabelMap; en?: RoleLabelMap }

/**
 * Custom role display names, live. A missing doc or a denied read (e.g. before
 * login) yields `{}` so callers fall back to the bundled defaults.
 */
export function useRoleLabels(): { data: RoleLabels | undefined; isLoading: boolean } {
  const [data, setData] = useState<RoleLabels | undefined>(undefined)

  useEffect(() => {
    return onSnapshot(
      doc(db, 'config', 'roleLabels'),
      (snap) => setData(snap.exists() ? (snap.data() as RoleLabels) : {}),
      (err) => {
        console.error('Role labels subscription error:', err)
        setData({})
      }
    )
  }, [])

  return { data, isLoading: data === undefined }
}

function clean(map: RoleLabelMap | undefined): RoleLabelMap {
  const out: RoleLabelMap = {}
  for (const key of ROLE_KEYS) {
    const value = map?.[key]?.trim()
    if (value) out[key] = value
  }
  return out
}

export function useSaveRoleLabels() {
  return useMutation({
    mutationFn: async (labels: RoleLabels) => {
      await setDoc(doc(db, 'config', 'roleLabels'), {
        ko: clean(labels.ko),
        en: clean(labels.en)
      })
    }
  })
}
