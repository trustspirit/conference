import { Navigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useProject } from '../contexts/ProjectContext'
import { useProjectRole, effectiveSystemRole } from '../hooks/useProjectRole'
import { ProjectRole } from '../types'
import NoProjectsPage from '../pages/NoProjectsPage'
import AwaitingAssignmentPage from '../pages/AwaitingAssignmentPage'
import { PageSkeleton } from './skeletons'
import SessionCheck from './SessionCheck'

interface Props {
  children: React.ReactNode
  /**
   * If provided, the user's effective ProjectRole in the currently selected project
   * must be one of these. super_admin always passes (promoted to 'admin').
   * If omitted, any authenticated user passes (assignment guard already handles unassigned users).
   */
  requiredRoles?: readonly ProjectRole[]
}

export default function ProtectedRoute({ children, requiredRoles }: Props) {
  const { user, appUser, loading: authLoading } = useAuth()
  const { currentProject, loading: projectsLoading } = useProject()
  const projectRole = useProjectRole()

  if (authLoading) return <SessionCheck />
  if (!user) return <Navigate to="/login" replace />

  if (requiredRoles) {
    // Wait for the project list before judging the role: on a hard refresh of an
    // admin URL the role is null until projects arrive, and redirecting then
    // would bounce staff to /my-requests. assignedProjectCount can be absent
    // (super_admin, legacy users), so the query's own loading flag is the
    // signal that always works. The AssignmentGuard handles truly-unassigned users.
    if (!appUser) return <SessionCheck />
    if (projectsLoading) return <PageSkeleton />

    // assignedProjectCount still counts a soft-deleted project, so a user whose
    // only project was deleted is "assigned" yet has nothing to open.
    if (!currentProject && (appUser.assignedProjectCount ?? 0) > 0) {
      const sys = effectiveSystemRole(appUser)
      return sys === 'admin' || sys === 'super_admin' ? (
        <NoProjectsPage />
      ) : (
        <AwaitingAssignmentPage />
      )
    }

    if (projectRole == null || !requiredRoles.includes(projectRole)) {
      return <Navigate to="/my-requests" replace />
    }
  }

  return <>{children}</>
}
