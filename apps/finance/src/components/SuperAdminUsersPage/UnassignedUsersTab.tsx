import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Select, TextField, useToast } from 'trust-ui-react'
import { useUsers } from '../../hooks/queries/useUsers'
import { useAddProjectMember } from '../../hooks/queries/useProjects'
import { useProject } from '../../contexts/ProjectContext'
import { isProjectClosed } from '../../lib/projectClosed'
import { useAssignableRoleOptions } from '../../lib/roleOptions'
import type { ProjectRole } from '../../types'
import EmptyState from '../EmptyState'
import { CardListSkeleton } from '../skeletons'
import UserIdentity from '../settings/UserIdentity'
import { isAwaitingAssignment, matchesUserSearch, userDisplayName } from '../settings/userHelpers'

interface Assignment {
  projectId: string
  role: ProjectRole
}

export default function UnassignedUsersTab() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { data: users = [], isLoading } = useUsers()
  const { projects, currentProject } = useProject()
  const addMember = useAddProjectMember()
  const roleOptions = useAssignableRoleOptions()
  const [search, setSearch] = useState('')
  const [assignments, setAssignments] = useState<Record<string, Assignment>>({})

  const projectOptions = useMemo(
    () =>
      projects.map((p) => ({
        value: p.id,
        label: isProjectClosed(p) ? `${p.name} (${t('project.closedBadge')})` : p.name
      })),
    [projects, t]
  )

  // assignedProjectCount is kept by a server trigger and lags the write, so a
  // user already present in a loaded project's memberRoles is treated as assigned.
  const pendingUsers = useMemo(() => {
    const assigned = new Set(projects.flatMap((p) => Object.keys(p.memberRoles ?? {})))
    return users
      .filter((u) => isAwaitingAssignment(u) && !assigned.has(u.uid))
      .sort((a, b) => (a.email || '').localeCompare(b.email || ''))
  }, [users, projects])
  const visibleUsers = pendingUsers.filter((u) => matchesUserSearch(u, search))

  const defaultProjectId = currentProject?.id ?? projects[0]?.id ?? ''
  const assignmentFor = (uid: string): Assignment =>
    assignments[uid] ?? { projectId: defaultProjectId, role: 'user' }
  const updateAssignment = (uid: string, patch: Partial<Assignment>) =>
    setAssignments((prev) => ({ ...prev, [uid]: { ...assignmentFor(uid), ...patch } }))

  const handleAssign = (uid: string, name: string) => {
    const { projectId, role } = assignmentFor(uid)
    const project = projects.find((p) => p.id === projectId)
    addMember.mutate(
      { projectId, uid, role },
      {
        onSuccess: () =>
          toast({
            variant: 'success',
            message: t('superAdmin.assigned', { name, project: project?.name ?? '' })
          }),
        onError: () => toast({ variant: 'danger', message: t('members.addFailed') })
      }
    )
  }

  if (isLoading) return <CardListSkeleton count={3} />
  if (pendingUsers.length === 0) {
    return (
      <EmptyState title={t('superAdmin.noPending')} description={t('superAdmin.noPendingHint')} />
    )
  }

  return (
    <section className="finance-panel rounded-lg p-3 sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <p className="text-xs text-finance-muted">
          {t('superAdmin.pendingHint', { count: pendingUsers.length })}
        </p>
        <div className="sm:w-64">
          <TextField
            type="search"
            size="sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('members.searchPlaceholder')}
            aria-label={t('members.searchPlaceholder')}
            fullWidth
          />
        </div>
      </div>
      {visibleUsers.length === 0 ? (
        <p className="mt-4 text-sm text-finance-muted">{t('members.noMatch')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-finance-border-soft border-t border-finance-border-soft">
          {visibleUsers.map((u) => {
            const sel = assignmentFor(u.uid)
            const name = userDisplayName(u)
            const assigning = addMember.isPending && addMember.variables?.uid === u.uid
            return (
              <li
                key={u.uid}
                className="flex flex-col gap-2 py-2.5 lg:flex-row lg:items-center lg:gap-3"
              >
                <div className="min-w-0 flex-1">
                  <UserIdentity user={u} pending />
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                  <div className="min-w-0 sm:w-48">
                    <Select
                      size="sm"
                      aria-label={t('project.select')}
                      placeholder={t('project.select')}
                      options={projectOptions}
                      value={sel.projectId}
                      onChange={(v) => updateAssignment(u.uid, { projectId: v as string })}
                      fullWidth
                    />
                  </div>
                  <div className="min-w-0 sm:w-40">
                    <Select
                      size="sm"
                      aria-label={t('role.label')}
                      options={roleOptions}
                      value={sel.role}
                      onChange={(v) => updateAssignment(u.uid, { role: v as ProjectRole })}
                      fullWidth
                    />
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="col-span-2 justify-self-end"
                    onClick={() => handleAssign(u.uid, name)}
                    disabled={!sel.projectId || (addMember.isPending && !assigning)}
                    loading={assigning}
                  >
                    {t('superAdmin.assign')}
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
