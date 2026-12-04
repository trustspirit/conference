import { Navigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { useProjectRole, effectiveSystemRole } from '../hooks/useProjectRole'
import { ProjectRole } from '../types'
import NoProjectsPage from '../pages/NoProjectsPage'
import AwaitingAssignmentPage from '../pages/AwaitingAssignmentPage'
import { PageSkeleton } from './skeletons'

interface Props {
  children: React.ReactNode
  requiredRoles?: readonly ProjectRole[]
}

export default function ProtectedRoute({ children, requiredRoles }: Props) {
  const { user, appUser, loading: authLoading } = useAuth()
  const { currentProject, loading: projectsLoading } = useProject()
  const projectRole = useProjectRole()

  if (authLoading) return <PageSkeleton />
  if (!user) return <Navigate to="/login" replace />

  if (requiredRoles) {
    // The role is null until projects load; redirecting earlier would bounce staff on a hard refresh.
    if (!appUser || projectsLoading) return <PageSkeleton />

    // assignedProjectCount still counts a soft-deleted project.
    if (!currentProject && (appUser.assignedProjectCount ?? 0) > 0) {
      const sys = effectiveSystemRole(appUser)
      return sys === 'admin' || sys === 'super_admin' ? (
        <NoProjectsPage />
      ) : (
        <AwaitingAssignmentPage />
      )
    }

    if (projectRole == null || !requiredRoles.includes(projectRole)) {
      return <Navigate to="/" replace />
    }
  }

  return <>{children}</>
}
