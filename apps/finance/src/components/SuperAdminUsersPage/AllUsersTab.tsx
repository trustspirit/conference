import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, IconButton, TextField, useToast } from 'trust-ui-react'
import { useUsers, useUpdateSystemRole, useDeleteUser } from '../../hooks/queries/useUsers'
import { useProject } from '../../contexts/ProjectContext'
import { useAuth } from '../../contexts/AuthContext'
import type { AppUser, ProjectRole } from '../../types'
import EmptyState from '../EmptyState'
import { ControlSkeleton, IdentitySkeleton, TableSkeleton, TextSkeleton } from '../skeletons'
import { TrashIcon } from '../Icons'
import FinanceTable from '../table/FinanceTable'
import UserIdentity from '../settings/UserIdentity'
import ConfirmActionDialog, { ConfirmAction } from '../settings/ConfirmActionDialog'
import { isAwaitingAssignment, matchesUserSearch, userDisplayName } from '../settings/userHelpers'

interface Membership {
  projectName: string
  role: ProjectRole
}

function isListedAccount(user: AppUser) {
  return (user.systemRole ?? 'member') === 'member'
}

export default function AllUsersTab() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { appUser } = useAuth()
  const { data: users = [], isLoading } = useUsers()
  const { projects } = useProject()
  const updateSystemRole = useUpdateSystemRole()
  const deleteUser = useDeleteUser()
  const [search, setSearch] = useState('')
  const [pendingAction, setPendingAction] = useState<ConfirmAction | null>(null)

  const membershipsByUser = useMemo(() => {
    const map: Record<string, Membership[]> = {}
    for (const p of projects) {
      for (const [uid, role] of Object.entries(p.memberRoles ?? {})) {
        ;(map[uid] ??= []).push({ projectName: p.name, role: role as ProjectRole })
      }
    }
    return map
  }, [projects])

  const listedUsers = useMemo(
    () =>
      users
        .filter(isListedAccount)
        .sort((a, b) => userDisplayName(a).localeCompare(userDisplayName(b), 'ko')),
    [users]
  )
  const visibleUsers = listedUsers.filter((u) => matchesUserSearch(u, search))

  const membershipText = (uid: string) => {
    const memberships = membershipsByUser[uid] ?? []
    if (memberships.length === 0) return t('superAdmin.noProjects')
    return memberships.map((m) => `${m.projectName} · ${t(`role.${m.role}`)}`).join(', ')
  }

  const promote = (user: AppUser) => {
    const name = userDisplayName(user)
    setPendingAction({
      title: t('superAdmin.promoteTitle'),
      message: t('superAdmin.promoteConfirm', { name }),
      confirmLabel: t('superAdmin.promote'),
      run: async () => {
        try {
          await updateSystemRole.mutateAsync({ uid: user.uid, systemRole: 'admin' })
          toast({ variant: 'success', message: t('superAdmin.promoted', { name }) })
        } catch (err) {
          toast({ variant: 'danger', message: t('common.saveError') })
          throw err
        }
      }
    })
  }

  const remove = (user: AppUser) => {
    const name = userDisplayName(user)
    setPendingAction({
      title: t('superAdmin.deleteTitle'),
      message: t('superAdmin.deleteConfirm', { name, email: user.email }),
      confirmLabel: t('common.delete'),
      tone: 'danger',
      run: async () => {
        try {
          await deleteUser.mutateAsync(user.uid)
          toast({ variant: 'success', message: t('superAdmin.deleted', { name }) })
        } catch (err) {
          toast({ variant: 'danger', message: t('superAdmin.deleteFailed') })
          throw err
        }
      }
    })
  }

  const actions = (u: AppUser) => (
    <div className="flex items-center justify-end gap-1">
      <Button variant="outline" size="sm" onClick={() => promote(u)}>
        {t('superAdmin.promote')}
      </Button>
      <IconButton
        shape="pill"
        label={t('common.delete')}
        tooltip
        size="sm"
        variant="ghost"
        disabled={u.uid === appUser?.uid}
        onClick={() => remove(u)}
        icon={<TrashIcon className="h-4 w-4" />}
      />
    </div>
  )

  return (
    <section>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <p className="text-xs text-finance-muted">
          {isLoading ? (
            <TextSkeleton w={16} />
          ) : (
            t('superAdmin.allHint', { count: listedUsers.length })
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
        <TableSkeleton
          columns={[
            t('field.displayName'),
            t('superAdmin.projectsColumn'),
            { label: t('common.actions'), align: 'right' }
          ]}
          cells={[
            <IdentitySkeleton key="name" />,
            <TextSkeleton key="projects" w={8} className="text-xs" />,
            <ControlSkeleton key="actions" width={120} className="ml-auto" />
          ]}
          cardsClassName="finance-panel divide-y divide-finance-border-soft rounded-lg"
          card={
            <div className="space-y-1.5 px-3 py-3">
              <IdentitySkeleton />
              <TextSkeleton w={8} className="block w-fit text-xs" />
              <ControlSkeleton width={120} className="ml-auto" />
            </div>
          }
        />
      ) : listedUsers.length === 0 ? (
        <EmptyState title={t('superAdmin.noUsers')} />
      ) : visibleUsers.length === 0 ? (
        <EmptyState title={t('members.noMatch')} />
      ) : (
        <>
          <div className="hidden sm:block">
            <FinanceTable>
              <FinanceTable.Head>
                <tr>
                  <FinanceTable.Th>{t('field.displayName')}</FinanceTable.Th>
                  <FinanceTable.Th>{t('superAdmin.projectsColumn')}</FinanceTable.Th>
                  <FinanceTable.Th align="right">{t('common.actions')}</FinanceTable.Th>
                </tr>
              </FinanceTable.Head>
              <FinanceTable.Body>
                {visibleUsers.map((u) => (
                  <FinanceTable.Row key={u.uid}>
                    <FinanceTable.Td>
                      <UserIdentity
                        user={u}
                        isMe={u.uid === appUser?.uid}
                        pending={isAwaitingAssignment(u)}
                      />
                    </FinanceTable.Td>
                    <FinanceTable.Td className="text-xs text-finance-body">
                      {membershipText(u.uid)}
                    </FinanceTable.Td>
                    <FinanceTable.Td align="right">{actions(u)}</FinanceTable.Td>
                  </FinanceTable.Row>
                ))}
              </FinanceTable.Body>
            </FinanceTable>
          </div>

          <ul className="finance-panel divide-y divide-finance-border-soft rounded-lg sm:hidden">
            {visibleUsers.map((u) => (
              <li key={u.uid} className="space-y-1.5 px-3 py-3">
                <UserIdentity
                  user={u}
                  isMe={u.uid === appUser?.uid}
                  pending={isAwaitingAssignment(u)}
                />
                <p className="text-xs text-finance-body">{membershipText(u.uid)}</p>
                {actions(u)}
              </li>
            ))}
          </ul>
        </>
      )}

      <ConfirmActionDialog action={pendingAction} onClose={() => setPendingAction(null)} />
    </section>
  )
}
