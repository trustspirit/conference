import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Banner, Button, useToast } from 'trust-ui-react'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { effectiveProjectRole, effectiveSystemRole } from '../hooks/useProjectRole'
import { useDeletedProjects, useRestoreProject } from '../hooks/queries/useProjects'
import { queryKeys } from '../hooks/queries/queryKeys'
import { getRemainingDeletionDays } from '../lib/projectDeletion'
import { listRouteAfterSwitch } from '../lib/globalPaths'
import type { Project } from '../types'

export default function DeletedProjectsBanner({ className = '' }: { className?: string }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { appUser } = useAuth()
  const { setCurrentProject } = useProject()
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const sys = effectiveSystemRole(appUser)
  const isAdmin = sys === 'admin' || sys === 'super_admin'
  const { data: deleted = [] } = useDeletedProjects({ enabled: isAdmin })
  const restore = useRestoreProject()

  const visible =
    // Conferences this user administers: every one for super_admin, and those a
    // system admin belongs to (effectiveProjectRole), matching the restore rule.
    deleted.filter((p) => effectiveProjectRole(appUser, p) === 'admin')

  if (!isAdmin || visible.length === 0) return null

  const handleRestore = async (projectId: string) => {
    try {
      await restore.mutateAsync(projectId)
      await queryClient.refetchQueries({ queryKey: queryKeys.projects.root() })
      const fallback = listRouteAfterSwitch(location.pathname)
      setCurrentProject({ id: projectId } as Project)
      if (fallback) navigate(fallback)
    } catch {
      toast({ variant: 'danger', message: t('project.restoreFailed') })
    }
  }

  return (
    <Banner
      status="warning"
      className={className}
      title={t('project.deletedBannerTitle')}
      description={
        <>
          <ul className="mt-1 divide-y divide-finance-border-soft">
            {visible.map((p) => {
              const days = getRemainingDeletionDays(p.deletedAt)
              return (
                <li key={p.id} className="flex items-center justify-between gap-3 py-1">
                  <span className="min-w-0 truncate">
                    <span className="text-finance-text">{p.name}</span>
                    <span className="ml-2 text-xs text-finance-muted">
                      {days > 0
                        ? t('project.autoDeleteDays', { days })
                        : t('project.autoDeletePending')}
                    </span>
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    onClick={() => handleRestore(p.id)}
                    disabled={restore.isPending}
                    loading={restore.isPending && restore.variables === p.id}
                  >
                    {t('project.restore')}
                  </Button>
                </li>
              )
            })}
          </ul>
          <p className="mt-1 text-xs text-finance-muted">{t('project.deletedBannerHint')}</p>
        </>
      }
    />
  )
}
