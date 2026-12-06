import { Banner, Button, Dialog, TextField } from 'trust-ui-react'
import { FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { collection, doc, serverTimestamp } from 'firebase/firestore'
import { db } from '@conference/firebase'
import { useAuth } from '../../contexts/AuthContext'
import { Project } from '../../types'
import { useCreateProject } from '../../hooks/queries/useProjects'
import { DEFAULT_APPROVAL_THRESHOLD } from '../../lib/roles'
import { DEFAULT_BUDGET_WARNING_THRESHOLD } from '../../lib/budgetUsage'
import { COLLECTIONS } from '../../../functions/src/shared/collections'

/** In a dialog (`inDialog`) the buttons go to Dialog.Actions, outside the scrolling content. */
export default function ProjectCreateForm({
  onCreated,
  onCancel,
  inDialog = false
}: {
  onCreated: (id: string) => void | Promise<void>
  onCancel?: () => void
  inDialog?: boolean
}) {
  const { t } = useTranslation()
  const coarse = useMediaQuery('(pointer: coarse)')
  const { appUser } = useAuth()
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const createProject = useCreateProject()

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !appUser || saving) return
    setSaving(true)
    setError('')
    try {
      const newDocRef = doc(collection(db, COLLECTIONS.projects))
      await createProject.mutateAsync({
        projectId: newDocRef.id,
        project: {
          name: name.trim(),
          description: desc.trim(),
          createdAt: serverTimestamp(),
          createdBy: {
            uid: appUser.uid,
            name: appUser.displayName || appUser.name,
            email: appUser.email
          },
          budgetConfig: { totalBudget: 0, byCode: {} },
          documentNo: '',
          directorApprovalThreshold: DEFAULT_APPROVAL_THRESHOLD,
          budgetWarningThreshold: DEFAULT_BUDGET_WARNING_THRESHOLD,
          memberRoles: { [appUser.uid]: 'admin' as const },
          isActive: true,
          visibility: 'hidden'
        } as unknown as Omit<Project, 'id'>
      })
      await onCreated(newDocRef.id)
    } catch (err) {
      console.error('Failed to create project:', err)
      setError(t('project.createFailed'))
    } finally {
      setSaving(false)
    }
  }

  const fields = (
    <div className="space-y-3">
      <TextField
        label={t('project.name')}
        required
        size="sm"
        fullWidth
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={t('project.namePlaceholder')}
        autoComplete="off"
        autoFocus={!coarse}
      />
      <TextField
        label={t('project.description')}
        size="sm"
        fullWidth
        value={desc}
        onChange={(e) => setDesc(e.target.value)}
        placeholder={t('project.descriptionPlaceholder')}
        autoComplete="off"
      />
      {error && <Banner status="danger" role="alert" title={error} />}
    </div>
  )
  const actions = (
    <>
      {onCancel && (
        <Button
          shape="pill"
          type="button"
          variant="outline"
          size="sm"
          onClick={onCancel}
          disabled={saving}
        >
          {t('common.cancel')}
        </Button>
      )}
      <Button
        shape="pill"
        type="submit"
        variant="primary"
        size="sm"
        disabled={!name.trim()}
        loading={saving}
      >
        {t('project.create')}
      </Button>
    </>
  )

  if (inDialog) {
    return (
      <form onSubmit={handleCreate} className="flex min-h-0 flex-col">
        <Dialog.Content>{fields}</Dialog.Content>
        <Dialog.Actions>{actions}</Dialog.Actions>
      </form>
    )
  }

  return (
    <form onSubmit={handleCreate} className="space-y-3">
      {fields}
      <div className="flex justify-end gap-2 pt-2">{actions}</div>
    </form>
  )
}
