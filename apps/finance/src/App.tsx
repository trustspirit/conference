import { lazy, Suspense } from 'react'
import {
  createBrowserRouter,
  RouterProvider,
  Navigate,
  Outlet,
  useLocation
} from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { queryClient } from './lib/queryClient'
import { ThemeProvider, ToastProvider } from 'trust-ui-react'
import { useMediaQuery } from './hooks/useMediaQuery'
import { useVisualViewportVars } from './hooks/useVisualViewportVars'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { ProjectProvider } from './contexts/ProjectContext'
import ProtectedRoute from './components/ProtectedRoute'
import OnboardingRedirect from './components/OnboardingRedirect'
import { PageSkeleton } from './components/skeletons'
import BootGate from './components/BootGate'
import ErrorBoundary from './components/ErrorBoundary'
import AwaitingAssignmentPage from './pages/AwaitingAssignmentPage'
import AwaitingAssignmentRoute from './components/AwaitingAssignmentRoute'
import NoProjectsPage from './pages/NoProjectsPage'
import LoginPage from './pages/LoginPage'
import { effectiveSystemRole } from './hooks/useProjectRole'
import { ChatProvider } from './contexts/ChatContext'
import RoleLabelsSync from './contexts/RoleLabelsSync'
import { ROUTE_ROLES } from './lib/roles'

const HomePage = lazy(() => import('./pages/HomePage'))
const RequestFormPage = lazy(() => import('./pages/RequestFormPage'))
const RequestDetailPage = lazy(() => import('./pages/RequestDetailPage'))
const AdminRequestsPage = lazy(() => import('./pages/AdminRequestsPage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const ProjectSetupGuidePage = lazy(() => import('./pages/ProjectSetupGuidePage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const SettlementPage = lazy(() => import('./pages/SettlementPage'))
const SettlementListPage = lazy(() => import('./pages/SettlementListPage'))
const SettlementReportPage = lazy(() => import('./pages/SettlementReportPage'))
const ResubmitPage = lazy(() => import('./pages/ResubmitPage'))
const ReceiptsPage = lazy(() => import('./pages/ReceiptsPage'))
const SuperAdminUsersPage = lazy(() => import('./pages/SuperAdminUsersPage'))
const RoleLabelsPage = lazy(() => import('./pages/RoleLabelsPage'))
const ArchivedReportsPage = lazy(() => import('./pages/ArchivedReportsPage'))
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'))
const UsageGuidePage = lazy(() => import('./pages/UsageGuidePage'))

function AssignmentGuard({ children }: { children: React.ReactNode }) {
  const { appUser } = useAuth()
  const location = useLocation()

  const SKIP_PATHS = ['/login', '/awaiting-assignment', '/no-projects', '/profile', '/welcome']
  if (SKIP_PATHS.includes(location.pathname)) return <>{children}</>

  // A user who still owes the first-run guide is sent there by OnboardingRedirect.
  if (!appUser) return <>{children}</>

  const sys = effectiveSystemRole(appUser)
  if (sys === 'super_admin') return <>{children}</>

  const count = appUser.assignedProjectCount ?? 0

  if (count === 0) {
    return sys === 'admin' ? <NoProjectsPage /> : <AwaitingAssignmentPage />
  }
  return <>{children}</>
}

function AppLayout() {
  return (
    <ProjectProvider>
      <ChatProvider>
        <ErrorBoundary>
          <BootGate>
            <Suspense fallback={<PageSkeleton />}>
              <OnboardingRedirect>
                <AssignmentGuard>
                  <Outlet />
                </AssignmentGuard>
              </OnboardingRedirect>
            </Suspense>
          </BootGate>
        </ErrorBoundary>
      </ChatProvider>
    </ProjectProvider>
  )
}

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/welcome', element: <OnboardingPage /> },
      {
        path: '/awaiting-assignment',
        element: (
          <ProtectedRoute>
            <AwaitingAssignmentRoute>
              <AwaitingAssignmentPage />
            </AwaitingAssignmentRoute>
          </ProtectedRoute>
        )
      },
      {
        path: '/no-projects',
        element: (
          <ProtectedRoute>
            <NoProjectsPage />
          </ProtectedRoute>
        )
      },
      {
        path: '/',
        element: (
          <ProtectedRoute>
            <HomePage />
          </ProtectedRoute>
        )
      },
      {
        path: '/request/new',
        element: (
          <ProtectedRoute>
            <RequestFormPage />
          </ProtectedRoute>
        )
      },
      {
        path: '/request/:id',
        element: (
          <ProtectedRoute>
            <RequestDetailPage />
          </ProtectedRoute>
        )
      },
      // The list moved to the main page; old bookmarks and email links land on it.
      { path: '/my-requests', element: <Navigate to="/#my-requests" replace /> },
      {
        path: '/request/resubmit/:id',
        element: (
          <ProtectedRoute>
            <ResubmitPage />
          </ProtectedRoute>
        )
      },
      {
        path: '/settings',
        element: (
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        )
      },
      {
        path: '/settings/guide',
        element: (
          <ProtectedRoute>
            <ProjectSetupGuidePage />
          </ProtectedRoute>
        )
      },
      {
        path: '/profile',
        element: (
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        )
      },
      {
        path: '/admin/requests',
        element: (
          <ProtectedRoute requiredRoles={ROUTE_ROLES.adminRequests}>
            <AdminRequestsPage />
          </ProtectedRoute>
        )
      },
      {
        path: '/admin/dashboard',
        element: (
          <ProtectedRoute requiredRoles={ROUTE_ROLES.dashboard}>
            <DashboardPage />
          </ProtectedRoute>
        )
      },
      {
        path: '/admin/users',
        element: (
          <ProtectedRoute requiredRoles={ROUTE_ROLES.users}>
            <AdminUsersPage />
          </ProtectedRoute>
        )
      },
      {
        path: '/admin/receipts',
        element: (
          <ProtectedRoute requiredRoles={ROUTE_ROLES.receipts}>
            <ReceiptsPage />
          </ProtectedRoute>
        )
      },
      {
        path: '/admin/settlement/new',
        element: (
          <ProtectedRoute requiredRoles={ROUTE_ROLES.settlementCreate}>
            <SettlementPage />
          </ProtectedRoute>
        )
      },
      {
        path: '/admin/settlements',
        element: (
          <ProtectedRoute requiredRoles={ROUTE_ROLES.settlements}>
            <SettlementListPage />
          </ProtectedRoute>
        )
      },
      {
        path: '/admin/settlement/:id',
        element: (
          <ProtectedRoute requiredRoles={ROUTE_ROLES.settlements}>
            <SettlementReportPage />
          </ProtectedRoute>
        )
      },
      {
        path: '/admin/archived-reports',
        element: (
          <ProtectedRoute>
            <ArchivedReportsPage />
          </ProtectedRoute>
        )
      },
      {
        path: '/guide',
        element: (
          <ProtectedRoute>
            <UsageGuidePage />
          </ProtectedRoute>
        )
      },
      {
        path: '/super-admin/users',
        element: (
          <ProtectedRoute>
            <SuperAdminUsersPage />
          </ProtectedRoute>
        )
      },
      {
        path: '/super-admin/roles',
        element: (
          <ProtectedRoute>
            <RoleLabelsPage />
          </ProtectedRoute>
        )
      },
      // Unknown paths land on the main page, which sends signed-out visitors to /login.
      { path: '*', element: <Navigate to="/" replace /> }
    ]
  }
])

export default function App() {
  // On phones a bottom toast would cover the bottom action bar and the chat button.
  const isWide = useMediaQuery('(min-width: 640px)')
  useVisualViewportVars()
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="light">
        <ToastProvider position={isWide ? 'bottom-center' : 'top-center'}>
          <AuthProvider>
            <RoleLabelsSync />
            <RouterProvider router={router} />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  )
}
