import { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { isPending } from '../lib/onboarding'

/**
 * The /awaiting-assignment URL is skipped by the assignment guard, so on its own it
 * would keep showing the waiting screen after an admin assigns a project. Anyone who
 * is no longer pending is moved on to the app.
 *
 * Only for the route: ProtectedRoute renders the waiting page in place for a user
 * whose only project was deleted, and that user must not be redirected from here.
 */
export default function AwaitingAssignmentRoute({ children }: { children: ReactNode }) {
  const { appUser } = useAuth()
  if (appUser && !isPending(appUser)) return <Navigate to="/my-requests" replace />
  return <>{children}</>
}
