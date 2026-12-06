import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Badge, Button, SegmentedControl, Skeleton, useToast } from 'trust-ui-react'
import { useProject } from '../contexts/ProjectContext'
import { useAuth } from '../contexts/AuthContext'
import Layout from '../components/Layout'
import PageHeader from '../components/PageHeader'
import TextLink from '../components/TextLink'
import { FormSkeleton } from '../components/skeletons'
import { StarIcon } from '../components/Icons'
import ProjectGeneralSettings from '../components/settings/ProjectGeneralSettings'
import ConfirmActionDialog, { ConfirmAction } from '../components/settings/ConfirmActionDialog'
import { useGlobalSettings, useUpdateGlobalSettings } from '../hooks/queries/useSettings'
import {
  useSoftDeleteProject,
  useCloseProject,
  useReopenProject,
  useSetProjectVisibility
} from '../hooks/queries/useProjects'
import { isProjectClosed } from '../lib/projectClosed'
import { effectiveSystemRole, useProjectRole } from '../hooks/useProjectRole'
import type { Project, ProjectVisibility } from '../types'
import { cn } from '../lib/cn'

function SettingsRow({ hint, children }: { hint: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <p className="text-sm text-finance-muted">{hint}</p>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function ProjectManagement({ project }: { project: Project }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { appUser } = useAuth()
  const { projects, setCurrentProject } = useProject()
  const { data: globalSettings, isLoading: settingsLoading } = useGlobalSettings()
  const updateSettings = useUpdateGlobalSettings()
  const softDelete = useSoftDeleteProject()
  const closeProject = useCloseProject()
  const reopenProject = useReopenProject()
  const setVisibility = useSetProjectVisibility()
  const [pendingAction, setPendingAction] = useState<ConfirmAction | null>(null)
  // The default project lives in /settings and deleting a whole conference stays
  // a system-admin action (firestore.rules), so conference admins don't see them.
  const sys = effectiveSystemRole(appUser)
  const isSystemAdmin = sys === 'admin' || sys === 'super_admin'

  const projectId = project.id
  const isDefault = projectId === (globalSettings?.defaultProjectId || '')
  const closed = isProjectClosed(project)
  // A closed conference takes only reopen and delete, but system admins may still flip visibility.
  const visibilityLocked = closed && !isSystemAdmin

  const handleSetDefault = async () => {
    try {
      await updateSettings.mutateAsync({ defaultProjectId: projectId })
      toast({ variant: 'success', message: t('project.defaultSet', { name: project.name }) })
    } catch {
      toast({ variant: 'danger', message: t('common.saveError') })
    }
  }

  const visibility: ProjectVisibility = project.visibility ?? 'hidden'

  const handleVisibilityChange = async (next: ProjectVisibility) => {
    if (next === visibility) return
    try {
      await setVisibility.mutateAsync({ projectId, visibility: next })
      toast({ variant: 'success', message: t('project.visibilityChanged') })
    } catch {
      toast({ variant: 'danger', message: t('common.saveError') })
    }
  }

  const handleClose = () => {
    if (!appUser) return
    setPendingAction({
      title: t('project.closeProject'),
      message: t('project.closeConfirm', { name: project.name }),
      confirmLabel: t('project.closeProject'),
      run: async () => {
        try {
          await closeProject.mutateAsync({
            projectId,
            closedBy: { uid: appUser.uid, name: appUser.name, email: appUser.email }
          })
        } catch (err) {
          toast({ variant: 'danger', message: t('project.closeFailed') })
          throw err
        }
      }
    })
  }

  const handleReopen = () => {
    setPendingAction({
      title: t('project.reopenProject'),
      message: t('project.reopenConfirm', { name: project.name }),
      confirmLabel: t('project.reopenProject'),
      run: async () => {
        try {
          await reopenProject.mutateAsync(projectId)
        } catch (err) {
          toast({ variant: 'danger', message: t('project.reopenFailed') })
          throw err
        }
      }
    })
  }

  const handleDelete = () => {
    const name = project.name
    setPendingAction({
      title: t('project.deleteTitle'),
      message: t('project.deleteConfirm', { name }),
      confirmLabel: t('common.delete'),
      tone: 'danger',
      run: async () => {
        try {
          await softDelete.mutateAsync(projectId)
          // A deleted project must not stay the default; leave the default unset.
          if (isDefault) await updateSettings.mutateAsync({ defaultProjectId: '' })
        } catch (err) {
          toast({ variant: 'danger', message: t('project.deleteFailed') })
          throw err
        }
        toast({ variant: 'success', message: t('project.deleted', { name }) })
        const remaining = projects.filter((p) => p.isActive && p.id !== projectId)
        if (remaining.length > 0) setCurrentProject(remaining[0])
      }
    })
  }

  return (
    <div className="space-y-4">
      <section className="finance-panel rounded-lg p-4 sm:p-6">
        <div
          className={cn(
            'mb-5 flex flex-wrap items-center justify-between gap-3',
            isSystemAdmin && 'min-h-[var(--tui-control-sm)]'
          )}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h3 className="min-w-0 break-words text-base font-semibold text-finance-text">
              {project.name}
            </h3>
            {closed && (
              <Badge variant="outline" color="secondary" size="sm">
                {t('project.closedBadge')}
              </Badge>
            )}
            {isDefault && (
              <Badge variant="subtle" color="success" size="sm">
                {t('project.isDefault')}
              </Badge>
            )}
          </div>
          {isSystemAdmin && settingsLoading && (
            <Skeleton width={120} height="var(--tui-control-sm)" shape="rect" />
          )}
          {isSystemAdmin && !settingsLoading && !isDefault && (
            <Button
              variant="outline"
              size="sm"
              startIcon={<StarIcon className="h-3.5 w-3.5" />}
              onClick={handleSetDefault}
              loading={updateSettings.isPending}
            >
              {t('project.setDefault')}
            </Button>
          )}
        </div>
        {closed && (
          <p className="mb-4 text-sm text-finance-muted">{t('project.closedDescription')}</p>
        )}
        <ProjectGeneralSettings key={projectId} project={project} />
      </section>

      <section className="finance-panel rounded-lg p-4 sm:p-6">
        <h3 className="mb-3 text-sm font-semibold text-finance-text">
          {t('project.visibilityTitle')}
        </h3>
        <SettingsRow hint={t('project.visibilityHint')}>
          <SegmentedControl<ProjectVisibility>
            aria-label={t('project.visibilityTitle')}
            value={visibility}
            onChange={handleVisibilityChange}
            options={[
              {
                value: 'public',
                label: t('project.visibilityPublic'),
                disabled: visibilityLocked
              },
              {
                value: 'hidden',
                label: t('project.visibilityHidden'),
                disabled: visibilityLocked
              }
            ]}
          />
        </SettingsRow>
      </section>

      <section className="finance-panel rounded-lg p-4 sm:p-6">
        <h3 className="mb-3 text-sm font-semibold text-finance-text">{t('project.members')}</h3>
        <SettingsRow hint={t('members.manageLink')}>
          <TextLink to="/admin/users">{t('members.manageLinkAction')}</TextLink>
        </SettingsRow>
      </section>

      {/* Lifecycle actions live apart from everyday settings so a misclick on
          "닫기/삭제" is not one row away from "기본 프로젝트 설정". */}
      <section className="finance-panel rounded-lg p-4 sm:p-6">
        <h3 className="mb-3 text-sm font-semibold text-finance-text">
          {t('project.lifecycleTitle')}
        </h3>
        <div className="space-y-4">
          <SettingsRow hint={closed ? t('project.reopenHint') : t('project.closeHint')}>
            <Button variant="outline" size="sm" onClick={closed ? handleReopen : handleClose}>
              {closed ? t('project.reopenProject') : t('project.closeProject')}
            </Button>
          </SettingsRow>
          {isSystemAdmin && (
            <>
              <div className="border-t border-finance-border-soft" />
              <SettingsRow hint={t('project.deleteHint')}>
                <Button variant="danger" size="sm" onClick={handleDelete}>
                  {t('project.deleteProject')}
                </Button>
              </SettingsRow>
            </>
          )}
        </div>
      </section>

      <ConfirmActionDialog action={pendingAction} onClose={() => setPendingAction(null)} />
    </div>
  )
}

export default function SettingsPage() {
  const { t } = useTranslation()
  const { currentProject, loading: projectsLoading } = useProject()
  const projectRole = useProjectRole()

  // Conference settings belong to the conference's admin (super_admin resolves to
  // 'admin' on every project). Everyone else is sent home once the role is known.
  // On a hard refresh the role is unknown until the project list arrives;
  // judging it earlier bounced admins off this page.
  if (projectsLoading) {
    return (
      <Layout>
        <div className="mx-auto max-w-2xl">
          <PageHeader title={t('project.projectSettings')} />
          <FormSkeleton fields={7} />
        </div>
      </Layout>
    )
  }

  if (projectRole !== 'admin' || !currentProject) {
    return <Navigate to="/" replace />
  }

  return (
    <Layout>
      <div className="mx-auto max-w-2xl">
        <PageHeader
          title={t('project.projectSettings')}
          action={{ label: t('setupGuide.openGuide'), to: '/settings/guide', variant: 'link' }}
        />
        <ProjectManagement project={currentProject} />
      </div>
    </Layout>
  )
}
