import { useEffect } from 'react'
import i18n from '../lib/i18n'
import { applyRoleLabels } from '../lib/roleNames'
import { useRoleLabels } from '../hooks/queries/useRoleLabels'
import { useAuth } from './AuthContext'

function Subscription() {
  const { data } = useRoleLabels()
  useEffect(() => {
    if (data) applyRoleLabels(i18n, data)
  }, [data])
  // Signing out unmounts this: fall back to the bundled names.
  useEffect(() => () => applyRoleLabels(i18n), [])
  return null
}

/**
 * Keeps i18next's role.* names in step with the custom role names. Only reads
 * them while someone is signed in (the doc is not readable before login).
 */
export default function RoleLabelsSync() {
  const { user } = useAuth()
  return user ? <Subscription /> : null
}
