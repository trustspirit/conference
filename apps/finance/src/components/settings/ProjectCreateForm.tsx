import { Banner, Button, TextField } from 'trust-ui-react'
import { FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { collection, doc, serverTimestamp } from 'firebase/firestore'
import { db } from '@conference/firebase'
import { useAuth } from '../../contexts/AuthContext'
import { Project } from '../../types'
import { useCreateProject } from '../../hooks/queries/useProjects'
import { DEFAULT_APPROVAL_THRESHOLD } from '../../lib/roles'

export default function ProjectCreateForm({
  onCreated,
  onCancel
}: {
  onCreated: (id: string) => void | Promise<void>
  onCancel?: () => void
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
      const newDocRef = doc(collection(db, 'projects'))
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
          budgetWarningThreshold: 85,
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

  return (
    <form onSubmit={handleCreate} className="space-y-3">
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
      <div className="flex justify-end gap-2 pt-2">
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
      </div>
    </form>
  )
}
