import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Spinner } from 'trust-ui-react'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { queryKeys } from '../hooks/queries/queryKeys'
import ProjectEntryShell from '../components/ProjectEntryShell'
import ProjectCreateForm from '../components/settings/ProjectCreateForm'

export default function NoProjectsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { appUser } = useAuth()
  const { projects, setCurrentProject } = useProject()

  const handleCreated = async (projectId: string) => {
    await queryClient.refetchQueries({ queryKey: queryKeys.projects.root() })
    setCurrentProject({ id: projectId })
    navigate('/settings', { replace: true })
  }

  // The project list already contains the new project while the server trigger
  // is still updating assignedProjectCount, which is what lets this screen go.
  if (projects.length > 0 && (appUser?.assignedProjectCount ?? 0) > 0) {
    return <Navigate to="/" replace />
  }
  // Only a member is waiting on that trigger; an admin who merely sees conferences is not.
  const isMember = !!appUser && projects.some((p) => p.memberRoles?.[appUser.uid] != null)
  if (isMember) {
    return (
      <ProjectEntryShell
        title={t('noProjects.preparingTitle')}
        description={t('noProjects.preparing')}
      >
        <Spinner size="sm" label={t('common.loading')} />
      </ProjectEntryShell>
    )
  }

  return (
    <ProjectEntryShell title={t('noProjects.title')} description={t('noProjects.description')}>
      <ProjectCreateForm onCreated={handleCreated} />
    </ProjectEntryShell>
  )
}
