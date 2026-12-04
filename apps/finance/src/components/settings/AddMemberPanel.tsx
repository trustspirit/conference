import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Select, Skeleton, TextField, useToast } from 'trust-ui-react'
import { useAuth } from '../../contexts/AuthContext'
import { effectiveSystemRole } from '../../hooks/useProjectRole'
import { useUsers } from '../../hooks/queries/useUsers'
import { useAddProjectMember } from '../../hooks/queries/useProjects'
import { useDeclineJoinRequest, useJoinRequests } from '../../hooks/queries/useSignupRequest'
import type { AppUser, Project, ProjectRole } from '../../types'
import { useAssignableRoleOptions } from '../../lib/roleOptions'
import UserIdentity from './UserIdentity'
import { isAwaitingAssignment, matchesUserSearch, userDisplayName } from './userHelpers'
import { roleNameValues } from '../../lib/roleNames'
import ConfirmActionDialog, { type ConfirmAction } from './ConfirmActionDialog'

/**
 * Adds existing accounts to the current project with a role chosen up front.
 * Signups that asked to join this project come first as join requests. Other
 * signups still waiting for a project are left out unless the viewer is a
 * super admin: rules refuse a project admin adding an account that asked for a
 * different project (or none).
 */
export default function AddMemberPanel({ project }: { project: Project }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { appUser } = useAuth()
  const isSuperAdmin = effectiveSystemRole(appUser) === 'super_admin'
  const { data: users = [], isLoading } = useUsers()
  const { data: joinRequestUsers = [] } = useJoinRequests(project.id)
  const addMember = useAddProjectMember()
  const declineRequest = useDeclineJoinRequest()
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null)
  const roleOptions = useAssignableRoleOptions()
  const [search, setSearch] = useState('')
  const [roles, setRoles] = useState<Record<string, ProjectRole>>({})

  // assignedProjectCount lags the write (server trigger), so anyone already in
  // memberRoles is dropped here rather than lingering as a request.
  const requests = useMemo(() => {
    const members = project.memberRoles ?? {}
    return joinRequestUsers
      .filter((u) => !(u.uid in members))
      .filter((u) => matchesUserSearch(u, search))
      .sort((a, b) => (a.email || '').localeCompare(b.email || ''))
  }, [joinRequestUsers, project.memberRoles, search])

  const candidates = useMemo(() => {
    const members = project.memberRoles ?? {}
    const requested = new Set(joinRequestUsers.map((u) => u.uid))
    return users
      .filter((u) => !(u.uid in members) && u.systemRole !== 'super_admin')
      .filter((u) => !requested.has(u.uid))
      .filter((u) => isSuperAdmin || !isAwaitingAssignment(u))
      .filter((u) => matchesUserSearch(u, search))
      .sort((a, b) => {
        const pendingFirst = Number(isAwaitingAssignment(b)) - Number(isAwaitingAssignment(a))
        return pendingFirst || (a.email || '').localeCompare(b.email || '')
      })
  }, [users, joinRequestUsers, project.memberRoles, search, isSuperAdmin])

  const handleAdd = (uid: string, name: string, approving: boolean) => {
    // A system admin is a conference admin wherever they are a member, so their
    // stored role is left at 'user': dropping the system role later then also
    // drops the admin rights here.
    const isSystemAdmin = users.find((u) => u.uid === uid)?.systemRole === 'admin'
    addMember.mutate(
      { projectId: project.id, uid, role: isSystemAdmin ? 'user' : (roles[uid] ?? 'user') },
      {
        onSuccess: () =>
          toast({
            variant: 'success',
            message: t(approving ? 'members.joinRequestApproved' : 'members.added', { name })
          }),
        onError: () => toast({ variant: 'danger', message: t('members.addFailed') })
      }
    )
  }

  const askDecline = (u: AppUser) => {
    const name = userDisplayName(u)
    setConfirm({
      title: t('members.joinRequestDeclineTitle'),
      message: t('members.joinRequestDeclineMessage', { name }),
      confirmLabel: t('members.joinRequestDecline'),
      tone: 'danger',
      run: async () => {
        try {
          await declineRequest.mutateAsync({ uid: u.uid, projectId: project.id })
          toast({ variant: 'success', message: t('members.joinRequestDeclined', { name }) })
        } catch (err) {
          toast({ variant: 'danger', message: t('members.joinRequestDeclineFailed') })
          throw err
        }
      }
    })
  }

  const rowProps = (u: AppUser, approving: boolean) => ({
    role: u.systemRole === 'admin' ? ('admin' as const) : (roles[u.uid] ?? 'user'),
    roleLocked: u.systemRole === 'admin',
    roleLockedHint: t('members.systemAdminAutoAdminHint', roleNameValues(t)),
    // 'admin' is never assignable here; a locked row only shows it.
    roleOptions:
      u.systemRole === 'admin' ? [{ value: 'admin', label: t('role.admin') }] : roleOptions,
    roleLabel: t('role.label'),
    onRoleChange: (role: ProjectRole) => setRoles((prev) => ({ ...prev, [u.uid]: role })),
    onAction: () => handleAdd(u.uid, userDisplayName(u), approving),
    busy: addMember.isPending && addMember.variables?.uid === u.uid,
    disabled: addMember.isPending && addMember.variables?.uid !== u.uid
  })

  return (
    <section className="finance-panel-soft rounded-lg p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-finance-text">{t('members.addTitle')}</h3>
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

      {requests.length > 0 && (
        <div
          data-testid="join-requests"
          className="mt-4 border-l-2 border-finance-warning pl-3 sm:pl-4"
        >
          <h4 className="text-sm font-semibold text-finance-text">
            {t('members.joinRequestsTitle')}
            <span className="ml-2 text-xs font-normal tabular-nums text-finance-warning">
              {t('members.joinRequestsCount', { count: requests.length })}
            </span>
          </h4>
          <p className="mt-0.5 text-xs text-finance-muted">{t('members.joinRequestsHint')}</p>
          <ul className="mt-2 divide-y divide-finance-border-soft border-t border-finance-border-soft">
            {requests.map((u) => (
              <CandidateRow
                key={u.uid}
                user={u}
                pending={false}
                approve
                actionLabel={t('members.joinRequestApprove')}
                declineLabel={t('members.joinRequestDecline')}
                onDecline={() => askDecline(u)}
                {...rowProps(u, true)}
              />
            ))}
          </ul>
        </div>
      )}

      {requests.length > 0 && (
        <h4 className="mt-5 text-sm font-semibold text-finance-text">
          {t('members.otherAccountsTitle')}
        </h4>
      )}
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
        <p data-testid="add-candidates" className="mt-4 text-sm text-finance-muted">
          {search ? t('members.noMatch') : t('members.everyoneAdded')}
        </p>
      ) : (
        <ul
          data-testid="add-candidates"
          className={`${requests.length > 0 ? 'mt-2' : 'mt-4'} max-h-80 divide-y divide-finance-border-soft overflow-y-auto border-t border-finance-border-soft`}
        >
          {candidates.map((u) => (
            <CandidateRow
              key={u.uid}
              user={u}
              pending={isAwaitingAssignment(u)}
              actionLabel={t('members.add')}
              {...rowProps(u, false)}
            />
          ))}
        </ul>
      )}
      <ConfirmActionDialog action={confirm} onClose={() => setConfirm(null)} />
    </section>
  )
}

function CandidateRow({
  user,
  pending,
  approve = false,
  actionLabel,
  role,
  roleLocked = false,
  roleLockedHint,
  roleOptions,
  roleLabel,
  onRoleChange,
  onAction,
  declineLabel,
  onDecline,
  busy,
  disabled
}: {
  user: AppUser
  pending: boolean
  approve?: boolean
  actionLabel: string
  role: ProjectRole
  roleLocked?: boolean
  roleLockedHint?: string
  roleOptions: Array<{ value: string; label: string }>
  roleLabel: string
  onRoleChange: (role: ProjectRole) => void
  onAction: () => void
  declineLabel?: string
  onDecline?: () => void
  busy: boolean
  disabled: boolean
}) {
  return (
    <li className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:gap-3">
      <div className="min-w-0 flex-1">
        <UserIdentity user={user} pending={pending} />
        {roleLocked && roleLockedHint && (
          <p className="mt-0.5 text-xs text-finance-muted">{roleLockedHint}</p>
        )}
      </div>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
          <Select
            size="sm"
            aria-label={roleLabel}
            options={roleOptions}
            value={role}
            disabled={roleLocked}
            onChange={(v) => onRoleChange(v as ProjectRole)}
            fullWidth
          />
        </div>
        {onDecline && (
          <Button
            variant="ghost"
            size="sm"
            className="whitespace-nowrap text-finance-danger"
            onClick={onDecline}
            disabled={busy || disabled}
          >
            {declineLabel}
          </Button>
        )}
        <Button
          variant={approve ? 'primary' : 'outline'}
          size="sm"
          shape={approve ? 'pill' : undefined}
          className={approve ? 'whitespace-nowrap px-4' : undefined}
          onClick={onAction}
          disabled={disabled}
          loading={busy}
        >
          {actionLabel}
        </Button>
      </div>
    </li>
  )
}
