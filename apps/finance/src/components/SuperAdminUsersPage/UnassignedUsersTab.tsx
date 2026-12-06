import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Select, TextField, useToast } from 'trust-ui-react'
import { useUsers } from '../../hooks/queries/useUsers'
import { useAddProjectMember } from '../../hooks/queries/useProjects'
import { useProject } from '../../contexts/ProjectContext'
import { useGlobalSettings } from '../../hooks/queries/useSettings'
import { isProjectClosed } from '../../lib/projectClosed'
import { useAssignableRoleOptions } from '../../lib/roleOptions'
import type { AppUser, ProjectRole } from '../../types'
import EmptyState from '../EmptyState'
import { ControlSkeleton, IdentitySkeleton, TextSkeleton } from '../skeletons'
import UserIdentity from '../settings/UserIdentity'
import { isAwaitingAssignment, matchesUserSearch, userDisplayName } from '../settings/userHelpers'
import { cn } from '../../lib/cn'

interface Assignment {
  projectId: string
  role: ProjectRole
}

export default function UnassignedUsersTab() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { data: users = [], isLoading } = useUsers()
  const { projects } = useProject()
  const { data: settings } = useGlobalSettings()
  const addMember = useAddProjectMember()
  const roleOptions = useAssignableRoleOptions()
  const [search, setSearch] = useState('')
  const [assignments, setAssignments] = useState<Record<string, Assignment>>({})

  // A closed conference refuses new members (firestore.rules).
  const projectOptions = useMemo(
    () => projects.filter((p) => !isProjectClosed(p)).map((p) => ({ value: p.id, label: p.name })),
    [projects]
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

  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  /** The project the signup asked for, if it is still one we can assign to. */
  const requestedProject = (u: AppUser) =>
    u.requestedProjectId ? projectById.get(u.requestedProjectId) : undefined

  // The page spans every conference, so the header's current one is not a default.
  const active = projects.filter((p) => p.isActive && !isProjectClosed(p))
  const fallbackProjectId =
    active.find((p) => p.id === settings?.defaultProjectId)?.id ?? active[0]?.id ?? ''
  const assignmentFor = (u: AppUser): Assignment => {
    const requested = requestedProject(u)
    return (
      assignments[u.uid] ?? {
        projectId: requested && !isProjectClosed(requested) ? requested.id : fallbackProjectId,
        role: 'user'
      }
    )
  }
  const updateAssignment = (u: AppUser, patch: Partial<Assignment>) =>
    setAssignments((prev) => ({ ...prev, [u.uid]: { ...assignmentFor(u), ...patch } }))

  const handleAssign = (u: AppUser, name: string) => {
    const uid = u.uid
    const { projectId, role } = assignmentFor(u)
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

  if (!isLoading && pendingUsers.length === 0) {
    return (
      <EmptyState title={t('superAdmin.noPending')} description={t('superAdmin.noPendingHint')} />
    )
  }

  return (
    <section className="finance-panel rounded-lg p-3 sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <p className="text-xs text-finance-muted">
          {isLoading ? (
            <TextSkeleton w={16} />
          ) : (
            t('superAdmin.pendingHint', { count: pendingUsers.length })
          )}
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
      {isLoading ? (
        <ul
          aria-busy="true"
          className="mt-3 divide-y divide-finance-border-soft border-t border-finance-border-soft"
        >
          {Array.from({ length: 3 }, (_, i) => (
            <li key={i} className="flex flex-col gap-2 py-2.5 lg:flex-row lg:items-center lg:gap-3">
              <div className="min-w-0 flex-1">
                <IdentitySkeleton />
                <TextSkeleton w={8} className="mt-0.5 block w-fit text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                <div className="min-w-0 sm:w-48">
                  <ControlSkeleton width="100%" />
                </div>
                <div className="min-w-0 sm:w-40">
                  <ControlSkeleton width="100%" />
                </div>
                <div className="col-span-2 justify-self-end">
                  <ControlSkeleton width={56} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : visibleUsers.length === 0 ? (
        <p className="mt-4 text-sm text-finance-muted">{t('members.noMatch')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-finance-border-soft border-t border-finance-border-soft">
          {visibleUsers.map((u) => {
            const sel = assignmentFor(u)
            const requested = requestedProject(u)
            const name = userDisplayName(u)
            const assigning = addMember.isPending && addMember.variables?.uid === u.uid
            return (
              <li
                key={u.uid}
                data-testid={`unassigned-${u.uid}`}
                className="flex flex-col gap-2 py-2.5 lg:flex-row lg:items-center lg:gap-3"
              >
                <div className="min-w-0 flex-1">
                  <UserIdentity user={u} pending />
                  <p
                    className={cn(
                      'mt-0.5 truncate text-xs',
                      requested ? 'text-finance-text' : 'text-finance-muted'
                    )}
                  >
                    {requested
                      ? t('superAdmin.requestedProject', { name: requested.name })
                      : t('superAdmin.requestedNone')}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                  <div className="min-w-0 sm:w-48">
                    <Select
                      size="sm"
                      aria-label={t('project.select')}
                      placeholder={t('project.select')}
                      options={projectOptions}
                      value={sel.projectId}
                      onChange={(v) => updateAssignment(u, { projectId: v as string })}
                      fullWidth
                    />
                  </div>
                  <div className="min-w-0 sm:w-40">
                    <Select
                      size="sm"
                      aria-label={t('role.label')}
                      options={roleOptions}
                      value={sel.role}
                      onChange={(v) => updateAssignment(u, { role: v as ProjectRole })}
                      fullWidth
                    />
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="col-span-2 justify-self-end"
                    onClick={() => handleAssign(u, name)}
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
