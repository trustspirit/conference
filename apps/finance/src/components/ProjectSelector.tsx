import { useState, useRef, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Badge, Button, Dialog, useToast } from 'trust-ui-react'
import { useTranslation } from 'react-i18next'
import { useProject } from '../contexts/ProjectContext'
import { useAuth } from '../contexts/AuthContext'
import { effectiveProjectRole, effectiveSystemRole } from '../hooks/useProjectRole'
import { CheckIcon, FolderIcon, ChevronDownIcon, RestoreIcon } from './Icons'
import ProjectCreateForm from './settings/ProjectCreateForm'
import { useDeletedProjects, useRestoreProject } from '../hooks/queries/useProjects'
import { queryKeys } from '../hooks/queries/queryKeys'
import { getRemainingDeletionDays } from '../lib/projectDeletion'
import { isProjectClosed } from '../lib/projectClosed'
import type { Project } from '../types'
import { createPortal } from 'react-dom'

const MENU_ITEM_CLASS =
  'flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-finance-primary-subtle focus-visible:bg-finance-primary-subtle focus-visible:outline-none'

/** Pages that span every conference: the header names no current one there. */
const GLOBAL_PATHS = ['/admin/archived-reports', '/super-admin/users', '/super-admin/roles']

/** Detail routes belong to one project; after a switch they fall back to their list (a request's is the main page). */
function listRouteAfterSwitch(pathname: string): string | null {
  if (/^\/admin\/settlement\/[^/]+$/.test(pathname)) return '/admin/settlements'
  if (/^\/request\/[^/]+$/.test(pathname)) return '/'
  return null
}

export default function ProjectSelector({ onMasthead = false }: { onMasthead?: boolean }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { currentProject, projects, setCurrentProject } = useProject()
  const { appUser } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const sys = effectiveSystemRole(appUser)
  const isAdmin = sys === 'admin' || sys === 'super_admin'
  const [open, setOpen] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const { data: deletedProjects = [] } = useDeletedProjects({ enabled: isAdmin })
  const restoreProject = useRestoreProject()
  const visibleDeleted =
    // Conferences this user administers: every one for super_admin, and those a
    // system admin belongs to (effectiveProjectRole), matching the restore rule.
    deletedProjects.filter((p) => effectiveProjectRole(appUser, p) === 'admin')

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const handleSelect = (project: Project) => {
    setOpen(false)
    if (project.id === currentProject?.id) return
    const fallback = listRouteAfterSwitch(location.pathname)
    setCurrentProject(project)
    if (fallback) navigate(fallback)
  }

  const handleCreated = async (newId: string) => {
    await queryClient.refetchQueries({ queryKey: queryKeys.projects.root() })
    setShowCreate(false)
    setCurrentProject({ id: newId })
  }

  const handleRestore = async (projectId: string) => {
    try {
      await restoreProject.mutateAsync(projectId)
      await queryClient.refetchQueries({ queryKey: queryKeys.projects.root() })
      setOpen(false)
      setCurrentProject({ id: projectId })
    } catch {
      toast({ variant: 'danger', message: t('project.restoreFailed') })
    }
  }

  if (GLOBAL_PATHS.includes(location.pathname)) {
    return (
      <span
        className={`flex h-8 items-center gap-1.5 px-1 text-sm font-semibold ${
          onMasthead ? 'text-white' : 'text-finance-primary'
        }`}
      >
        <FolderIcon className="h-4 w-4 shrink-0" />
        {t('project.allConferences')}
      </span>
    )
  }

  if (projects.length <= 1 && !isAdmin) return null

  const currentClosed = isProjectClosed(currentProject)

  return (
    <>
      <div ref={rootRef} className="relative">
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="true"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={`flex h-8 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors sm:max-w-[240px] ${
            onMasthead
              ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
              : 'border-finance-border bg-white text-finance-primary hover:bg-finance-primary-subtle'
          }`}
        >
          <FolderIcon className="h-4 w-4 shrink-0" />
          <span className="truncate">{currentProject?.name || t('project.select')}</span>
          {currentClosed && (
            <span
              className={`shrink-0 text-xs font-normal ${onMasthead ? 'text-white/70' : 'text-finance-muted'}`}
            >
              {t('project.closedBadge')}
            </span>
          )}
          <ChevronDownIcon
            className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {open && (
          <div className="finance-panel-soft absolute left-0 top-full z-50 mt-1 w-[min(18rem,calc(100vw-2rem))] rounded-lg py-1">
            <p className="px-3 pb-1 pt-1.5 text-xs text-finance-muted">
              {t('project.switchTitle')}
            </p>
            <ul className="max-h-72 overflow-y-auto">
              {projects.map((p) => {
                const selected = currentProject?.id === p.id
                const role = effectiveProjectRole(appUser, p)
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      aria-current={selected ? 'true' : undefined}
                      onClick={() => handleSelect(p)}
                      className={`${MENU_ITEM_CLASS} ${selected ? 'font-semibold text-finance-primary' : 'text-finance-text'}`}
                    >
                      <span className="flex w-4 shrink-0 justify-center">
                        {selected && <CheckIcon className="h-3.5 w-3.5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{p.name}</span>
                        {role && (
                          <span className="block truncate text-xs font-normal text-finance-muted">
                            {t(`role.${role}`)}
                          </span>
                        )}
                      </span>
                      {isProjectClosed(p) && (
                        <Badge variant="outline" color="secondary" size="sm" className="shrink-0">
                          {t('project.closedBadge')}
                        </Badge>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>

            {isAdmin && (
              <div className="mt-1 border-t border-finance-border-soft pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    setShowCreate(true)
                  }}
                  className={`${MENU_ITEM_CLASS} text-finance-primary`}
                >
                  <span className="flex w-4 shrink-0 justify-center">+</span>
                  {t('project.create')}
                </button>
              </div>
            )}

            {isAdmin && visibleDeleted.length > 0 && (
              <div className="mt-1 border-t border-finance-border-soft pt-1">
                <p className="px-3 py-1 text-xs text-finance-muted">
                  {t('project.recentlyDeleted')}
                </p>
                {visibleDeleted.map((p) => {
                  const days = getRemainingDeletionDays(p.deletedAt)
                  const restoring = restoreProject.isPending && restoreProject.variables === p.id
                  return (
                    <div key={p.id} className="flex items-center justify-between gap-2 px-3 py-1">
                      <div className="min-w-0">
                        <p className="truncate text-sm text-finance-muted line-through">{p.name}</p>
                        <p className="text-xs text-finance-muted">
                          {days > 0
                            ? t('project.autoDeleteDays', { days })
                            : t('project.autoDeletePending')}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        startIcon={<RestoreIcon className="h-3.5 w-3.5" />}
                        onClick={() => handleRestore(p.id)}
                        disabled={restoreProject.isPending && !restoring}
                        loading={restoring}
                      >
                        {t('project.restore')}
                      </Button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Portaled out of the masthead, whose token overrides would turn the dialog white-on-white. */}
      {createPortal(
        <Dialog open={showCreate} onClose={() => setShowCreate(false)} size="sm">
          <Dialog.Title onClose={() => setShowCreate(false)}>{t('project.create')}</Dialog.Title>
          <Dialog.Content>
            {showCreate && (
              <div className="pb-5">
                <ProjectCreateForm
                  onCreated={handleCreated}
                  onCancel={() => setShowCreate(false)}
                />
              </div>
            )}
          </Dialog.Content>
        </Dialog>,
        document.body
      )}
    </>
  )
}
