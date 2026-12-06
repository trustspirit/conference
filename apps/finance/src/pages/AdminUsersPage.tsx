import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router-dom'
import { Banner, IconButton, Menu, Popover, Select, TextField, useToast } from 'trust-ui-react'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { effectiveSystemRole, useProjectRole } from '../hooks/useProjectRole'
import { accountDeletionDenial } from '../../functions/src/shared/accountDeletion'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useProjectMembers, ProjectMember } from '../hooks/queries/useProjectMembers'
import { useJoinRequests } from '../hooks/queries/useSignupRequest'
import {
  useUsers,
  useUpdateProjectMemberRole,
  useRemoveProjectMember,
  useDeleteUser
} from '../hooks/queries/useUsers'
import { ProjectRole } from '../types'
import Layout from '../components/Layout'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import {
  ControlSkeleton,
  IdentitySkeleton,
  TableSkeleton,
  TextSkeleton
} from '../components/skeletons'
import { MoreIcon } from '../components/Icons'
import FinanceTable from '../components/table/FinanceTable'
import AddMemberPanel from '../components/settings/AddMemberPanel'
import MemberBankInfo from '../components/settings/MemberBankInfo'
import ConfirmActionDialog, { ConfirmAction } from '../components/settings/ConfirmActionDialog'
import {
  isListedMember,
  matchesUserSearch,
  userDisplayName
} from '../components/settings/userHelpers'
import { PROJECT_ROLE_RANK, useAssignableRoleOptions } from '../lib/roleOptions'
import { roleNameValues } from '../lib/roleNames'
import { isProjectClosed } from '../lib/projectClosed'

function MemberName({ member, isMe }: { member: ProjectMember; isMe: boolean }) {
  const { t } = useTranslation()
  const showLegalName = !!member.displayName && !!member.name && member.displayName !== member.name
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <Popover
        content={
          <div className="w-64 p-1">
            <MemberBankInfo user={member} />
          </div>
        }
        label={t('field.bankAndAccount')}
      >
        <button
          type="button"
          className="truncate text-left text-sm font-medium text-finance-text underline decoration-finance-border decoration-dotted underline-offset-4 hover:text-finance-primary"
        >
          {userDisplayName(member)}
        </button>
      </Popover>
      {showLegalName && (
        <span className="shrink-0 text-xs text-finance-muted">({member.name})</span>
      )}
      {isMe && <span className="shrink-0 text-xs text-finance-primary">{t('users.me')}</span>}
    </span>
  )
}

export function MemberControls({
  member,
  isMe,
  locked = false,
  onRoleChange,
  onRemove,
  onDeleteAccount
}: {
  member: ProjectMember
  isMe: boolean
  locked?: boolean
  onRoleChange: (member: ProjectMember, role: ProjectRole) => void
  onRemove: (member: ProjectMember) => void
  onDeleteAccount?: (member: ProjectMember) => void
}) {
  const { t } = useTranslation()
  const assignableOptions = useAssignableRoleOptions()
  // A system admin is a conference admin wherever they are a member, whatever is
  // stored, so the role cannot be changed here. Removing them still works.
  const isSystemAdmin = member.systemRole === 'admin'
  const roleOptions = isSystemAdmin
    ? [{ value: 'admin', label: t('role.admin') }]
    : assignableOptions
  return (
    <div className="flex items-center gap-1.5">
      <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
        <Select
          size="sm"
          aria-label={t('role.label')}
          options={roleOptions}
          value={isSystemAdmin ? 'admin' : member.projectRole}
          disabled={isMe || isSystemAdmin || locked}
          onChange={(v) => onRoleChange(member, v as ProjectRole)}
          fullWidth
        />
        {isSystemAdmin && (
          <p className="mt-1 text-xs text-finance-muted">
            {t('members.systemAdminRoleHint', roleNameValues(t))}
          </p>
        )}
      </div>
      <Menu>
        <Menu.Trigger>
          <IconButton
            shape="pill"
            label={t('common.more')}
            size="sm"
            variant="ghost"
            disabled={isMe || (locked && !onDeleteAccount)}
            icon={<MoreIcon />}
          />
        </Menu.Trigger>
        <Menu.Content>
          <Menu.Item onClick={() => onRemove(member)} disabled={locked}>
            {t('members.remove')}
          </Menu.Item>
          {onDeleteAccount && (
            <>
              <Menu.Divider />
              <Menu.Item onClick={() => onDeleteAccount(member)} danger>
                {t('members.deleteAccount')}
              </Menu.Item>
            </>
          )}
        </Menu.Content>
      </Menu>
    </div>
  )
}

// System admins sort with the admins they act as.
const rank = (m: ProjectMember) =>
  PROJECT_ROLE_RANK[m.systemRole === 'admin' ? 'admin' : m.projectRole] ?? 99

export default function AdminUsersPage() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { appUser: currentUser } = useAuth()
  const { currentProject } = useProject()
  const projectRole = useProjectRole()
  const { data: members = [], isLoading, error } = useProjectMembers()
  // The add panel above loads these too; the list waits for it so its growth pushes nothing.
  const users = useUsers()
  const joinRequests = useJoinRequests(currentProject?.id)
  const panelSettled = !users.isLoading && !joinRequests.isLoading
  const updateRole = useUpdateProjectMemberRole()
  const removeMember = useRemoveProjectMember()
  const deleteUser = useDeleteUser()
  // One layout at a time: a hidden duplicate would also own a Menu anchored to nothing.
  const isWide = useMediaQuery('(min-width: 768px)')
  const sysRole = effectiveSystemRole(currentUser)
  const [search, setSearch] = useState('')
  const [pendingAction, setPendingAction] = useState<ConfirmAction | null>(null)

  const listedMembers = useMemo(
    () =>
      members
        .filter(isListedMember)
        .sort(
          (a, b) => rank(a) - rank(b) || userDisplayName(a).localeCompare(userDisplayName(b), 'ko')
        ),
    [members]
  )
  const visibleMembers = useMemo(
    () => listedMembers.filter((m) => matchesUserSearch(m, search)),
    [listedMembers, search]
  )

  if (projectRole !== 'admin' || !currentProject) {
    return <Navigate to="/" replace />
  }
  const projectId = currentProject.id
  // A closed conference refuses member writes (firestore.rules); deleting an account still works.
  const closed = isProjectClosed(currentProject)

  const handleRoleChange = (member: ProjectMember, role: ProjectRole) => {
    if (member.uid === currentUser?.uid) {
      toast({ variant: 'danger', message: t('users.selfChangeError') })
      return
    }
    if (role === member.projectRole) return
    const name = userDisplayName(member)
    setPendingAction({
      title: t('members.roleChangeTitle'),
      message: t('members.roleChangeConfirm', { name, role: t(`role.${role}`) }),
      confirmLabel: t('members.roleChangeAction'),
      run: async () => {
        try {
          await updateRole.mutateAsync({ projectId, uid: member.uid, role })
          toast({ variant: 'success', message: t('members.roleChanged', { name }) })
        } catch (err) {
          toast({ variant: 'danger', message: t('users.roleChangeFailed') })
          throw err
        }
      }
    })
  }

  const handleRemove = (member: ProjectMember) => {
    if (member.uid === currentUser?.uid) return
    const name = userDisplayName(member)
    setPendingAction({
      title: t('members.removeTitle'),
      message: t('members.removeConfirm', { name }),
      confirmLabel: t('members.remove'),
      tone: 'danger',
      run: async () => {
        try {
          await removeMember.mutateAsync({ projectId, uid: member.uid })
          toast({ variant: 'success', message: t('members.removed', { name }) })
        } catch (err) {
          toast({ variant: 'danger', message: t('users.removeFromProjectFailed') })
          throw err
        }
      }
    })
  }

  const handleDeleteAccount = (member: ProjectMember) => {
    if (member.uid === currentUser?.uid) return
    const name = userDisplayName(member)
    setPendingAction({
      title: t('members.deleteAccountTitle'),
      message: t('members.deleteAccountConfirm', { name, email: member.email }),
      confirmLabel: t('members.deleteAccount'),
      tone: 'danger',
      run: async () => {
        try {
          await deleteUser.mutateAsync(member.uid)
          toast({ variant: 'success', message: t('members.accountDeleted', { name }) })
        } catch (err) {
          toast({ variant: 'danger', message: t('superAdmin.deleteFailed') })
          throw err
        }
      }
    })
  }

  const isMe = (m: ProjectMember) => m.uid === currentUser?.uid
  // Mirrors the deleteUser function's check, so the action is offered only where it succeeds.
  const deleteAccountFor = (m: ProjectMember) =>
    currentUser &&
    accountDeletionDenial({
      callerUid: currentUser.uid,
      callerRole: sysRole,
      targetUid: m.uid,
      targetRole: m.systemRole ?? null
    }) === null
      ? handleDeleteAccount
      : undefined

  const renderList = () => {
    if (isLoading)
      return (
        <TableSkeleton
          rows={5}
          from="md"
          columns={[
            t('field.displayName'),
            t('field.email'),
            t('field.phone'),
            { label: t('role.label'), className: 'w-[15rem]' }
          ]}
          cells={[
            <TextSkeleton key="name" w={4} className="text-sm font-medium" />,
            <TextSkeleton key="email" w={8} />,
            <TextSkeleton key="phone" w={6} />,
            <ControlSkeleton key="role" width="100%" />
          ]}
          cardsClassName="finance-panel divide-y divide-finance-border-soft rounded-lg"
          card={
            <div className="space-y-2 px-3 py-3">
              <IdentitySkeleton />
              <ControlSkeleton width="100%" />
            </div>
          }
        />
      )
    if (error) return <Banner status="danger" title={t('common.loadError')} />
    if (listedMembers.length === 0) {
      return (
        <EmptyState
          title={t('members.noOtherMembers', roleNameValues(t))}
          description={t('members.noOtherMembersHint')}
        />
      )
    }
    if (visibleMembers.length === 0) return <EmptyState title={t('members.noMatch')} />
    return isWide ? (
      <div>
        <FinanceTable>
          <FinanceTable.Head>
            <tr>
              <FinanceTable.Th>{t('field.displayName')}</FinanceTable.Th>
              <FinanceTable.Th>{t('field.email')}</FinanceTable.Th>
              <FinanceTable.Th>{t('field.phone')}</FinanceTable.Th>
              <FinanceTable.Th className="w-[15rem]">{t('role.label')}</FinanceTable.Th>
            </tr>
          </FinanceTable.Head>
          <FinanceTable.Body>
            {visibleMembers.map((m) => (
              <FinanceTable.Row key={m.uid}>
                <FinanceTable.Td>
                  <MemberName member={m} isMe={isMe(m)} />
                </FinanceTable.Td>
                <FinanceTable.Td className="text-finance-muted">{m.email}</FinanceTable.Td>
                <FinanceTable.Td className="text-finance-muted">{m.phone || '-'}</FinanceTable.Td>
                <FinanceTable.Td>
                  <MemberControls
                    member={m}
                    isMe={isMe(m)}
                    locked={closed}
                    onRoleChange={handleRoleChange}
                    onRemove={handleRemove}
                    onDeleteAccount={deleteAccountFor(m)}
                  />
                </FinanceTable.Td>
              </FinanceTable.Row>
            ))}
          </FinanceTable.Body>
        </FinanceTable>
      </div>
    ) : (
      <ul className="finance-panel divide-y divide-finance-border-soft rounded-lg">
        {visibleMembers.map((m) => (
          <li key={m.uid} className="space-y-2 px-3 py-3">
            <div className="min-w-0">
              <MemberName member={m} isMe={isMe(m)} />
              <p className="truncate text-xs text-finance-muted">
                {m.email}
                {m.phone ? ` · ${m.phone}` : ''}
              </p>
            </div>
            <MemberControls
              member={m}
              isMe={isMe(m)}
              locked={closed}
              onRoleChange={handleRoleChange}
              onRemove={handleRemove}
              onDeleteAccount={deleteAccountFor(m)}
            />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <Layout>
      <PageHeader
        title={t('users.title')}
        description={currentProject.name}
        actions={[
          { label: t('members.roleGuideLink'), to: '/guide', variant: 'link' as const },
          ...(effectiveSystemRole(currentUser) === 'super_admin'
            ? [{ label: t('superAdmin.title'), to: '/super-admin/users', variant: 'link' as const }]
            : [])
        ]}
      />

      {closed && (
        <p className="mb-4 text-sm text-finance-muted">{t('project.closedDescription')}</p>
      )}
      <div className="mb-6">
        <AddMemberPanel project={currentProject} />
      </div>

      {panelSettled && (
        <section>
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-finance-text">
                {t('members.listTitle')}
                {!isLoading && (
                  <span className="ml-1.5 font-normal text-finance-muted">
                    {t('project.memberCount', { count: listedMembers.length })}
                  </span>
                )}
              </h3>
              <p className="mt-0.5 text-xs text-finance-muted">
                {t('members.adminsHiddenHint', roleNameValues(t))}
              </p>
            </div>
            {(isLoading || listedMembers.length > 0) && (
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
            )}
          </div>
          {renderList()}
        </section>
      )}

      <ConfirmActionDialog action={pendingAction} onClose={() => setPendingAction(null)} />
    </Layout>
  )
}
