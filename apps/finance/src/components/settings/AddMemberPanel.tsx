import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Select, Skeleton, TextField, useToast } from 'trust-ui-react'
import { useUsers } from '../../hooks/queries/useUsers'
import { useAddProjectMember } from '../../hooks/queries/useProjects'
import type { Project, ProjectRole } from '../../types'
import { useAssignableRoleOptions } from '../../lib/roleOptions'
import UserIdentity from './UserIdentity'
import { isAwaitingAssignment, matchesUserSearch, userDisplayName } from './userHelpers'

/**
 * Adds existing accounts to the current project with a role chosen up front.
 * Signups that belong to no project yet are listed first: they are the people
 * waiting on the "awaiting assignment" screen.
 */
export default function AddMemberPanel({ project }: { project: Project }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { data: users = [], isLoading } = useUsers()
  const addMember = useAddProjectMember()
  const roleOptions = useAssignableRoleOptions()
  const [search, setSearch] = useState('')
  const [roles, setRoles] = useState<Record<string, ProjectRole>>({})

  const candidates = useMemo(() => {
    const members = project.memberRoles ?? {}
    return users
      .filter((u) => !(u.uid in members) && u.systemRole !== 'super_admin')
      .filter((u) => matchesUserSearch(u, search))
      .sort((a, b) => {
        const pendingFirst = Number(isAwaitingAssignment(b)) - Number(isAwaitingAssignment(a))
        return pendingFirst || (a.email || '').localeCompare(b.email || '')
      })
  }, [users, project.memberRoles, search])

  const pendingCount = useMemo(
    () => candidates.filter((u) => isAwaitingAssignment(u)).length,
    [candidates]
  )

  const handleAdd = (uid: string, name: string) => {
    addMember.mutate(
      { projectId: project.id, uid, role: roles[uid] ?? 'user' },
      {
        onSuccess: () => toast({ variant: 'success', message: t('members.added', { name }) }),
        onError: () => toast({ variant: 'danger', message: t('members.addFailed') })
      }
    )
  }

  return (
    <section className="finance-panel-soft rounded-lg p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-finance-text">
            {t('members.addTitle')}
            {pendingCount > 0 && (
              <span className="ml-2 text-xs font-normal text-finance-warning">
                {t('members.pendingCount', { count: pendingCount })}
              </span>
            )}
          </h3>
          <p className="mt-0.5 text-xs text-finance-muted">{t('members.addHint')}</p>
        </div>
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
        <div aria-busy="true" className="mt-4 space-y-3 border-t border-finance-border-soft pt-3">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex items-center justify-between gap-3">
              <div className="space-y-1.5">
                <Skeleton width={120} height={14} />
                <Skeleton width={180} height={12} />
              </div>
              <Skeleton width={200} height="var(--tui-control-sm)" shape="rect" />
            </div>
          ))}
        </div>
      ) : candidates.length === 0 ? (
        <p className="mt-4 text-sm text-finance-muted">
          {search ? t('members.noMatch') : t('members.everyoneAdded')}
        </p>
      ) : (
        <ul className="mt-4 max-h-80 divide-y divide-finance-border-soft overflow-y-auto border-t border-finance-border-soft">
          {candidates.map((u) => {
            const name = userDisplayName(u)
            const adding = addMember.isPending && addMember.variables?.uid === u.uid
            return (
              <li
                key={u.uid}
                className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:gap-3"
              >
                <div className="min-w-0 flex-1">
                  <UserIdentity user={u} pending={isAwaitingAssignment(u)} />
                </div>
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
                    <Select
                      size="sm"
                      aria-label={t('role.label')}
                      options={roleOptions}
                      value={roles[u.uid] ?? 'user'}
                      onChange={(v) => setRoles((prev) => ({ ...prev, [u.uid]: v as ProjectRole }))}
                      fullWidth
                    />
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleAdd(u.uid, name)}
                    disabled={addMember.isPending && !adding}
                    loading={adding}
                  >
                    {t('members.add')}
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
