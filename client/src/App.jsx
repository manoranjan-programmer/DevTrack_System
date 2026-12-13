import { lazy, Suspense } from 'react';
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Outlet, Route, Routes, Link } from 'react-router-dom';
import { authQueryKey, AuthProvider, useAuth } from './context/AuthContext.jsx';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext.jsx';
import { clearStoredToken } from './services/api.js';
import { ToastProvider } from './components/common/Toast.jsx';
import { ErrorState, PageHeader, Spinner } from './components/common/Primitives.jsx';
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx';
import LandingPage from './pages/LandingPage.jsx';

const AppShell = lazy(() => import('./layouts/AppShell.jsx'));
const ApprovalsPage = lazy(() => import('./pages/ApprovalsPage.jsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const IssueDetailsPage = lazy(() => import('./pages/IssueDetailsPage.jsx'));
const IssuesPage = lazy(() => import('./pages/IssuesPage.jsx'));
const KanbanBoard = lazy(() => import('./components/kanban/KanbanBoard.jsx'));
const MyIssuesPage = lazy(() => import('./pages/MyIssuesPage.jsx'));
const MySubmissionsPage = lazy(() => import('./pages/MySubmissionsPage.jsx'));
const MyTasksPage = lazy(() => import('./pages/MyTasksPage.jsx'));
const ProjectDetailsPage = lazy(() => import('./pages/ProjectDetailsPage.jsx'));
const ProjectAnalyticsPage = lazy(() => import('./pages/ProjectAnalyticsPage.jsx'));
const ProjectsPage = lazy(() => import('./pages/ProjectsPage.jsx'));
const ReportBugPage = lazy(() => import('./pages/ReportBugPage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));
const SubmissionsPage = lazy(() => import('./pages/SubmissionsPage.jsx'));
const TeamPage = lazy(() => import('./pages/TeamPage.jsx'));
const TestCasesPage = lazy(() => import('./pages/TestCasesPage.jsx'));
const TestHistoryPage = lazy(() => import('./pages/TestHistoryPage.jsx'));
const TestingQueuePage = lazy(() => import('./pages/TestingQueuePage.jsx'));

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError(error, query) {
      if (error?.response?.status === 401 && query.queryKey[0] !== 'auth') {
        clearStoredToken();
        queryClient.setQueryData(authQueryKey, null);
      }
    },
  }),
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 20_000,
    },
  },
});

function ProtectedLayout() {
  const { user, isLoading, error } = useAuth();
  if (isLoading) return <Spinner label="Checking your session" />;
  if (error) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20">
        <ErrorState message="We could not verify your session. Check your connection and reload the page." />
        <button
          type="button"
          className="mt-4 text-sm font-medium text-brand"
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return (
    <WorkspaceProvider>
      <Outlet />
    </WorkspaceProvider>
  );
}

function RoleGuard({ allowedRoles, children }) {
  const { projectsLoading, hasAnyRole } = useWorkspace();
  if (projectsLoading) return <Spinner label="Checking workspace permissions" />;
  if (!hasAnyRole(allowedRoles)) {
    return <Navigate to="/unauthorized" replace />;
  }
  return children;
}

function AnalyticsIndexPage() {
  const { projects, selectedProjectId } = useWorkspace();
  if (selectedProjectId) {
    return <Navigate to={`/projects/${selectedProjectId}/analytics`} replace />;
  }
  return (
    <>
      <PageHeader
        eyebrow="Analytics"
        title="Project Analytics"
        description="Select a project to inspect detailed status, workload, and QA metrics."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((project) => (
          <Link
            key={project._id}
            to={`/projects/${project._id}/analytics`}
            className="rounded-xl border border-line bg-white p-5 transition hover:border-blue-200 hover:shadow-sm"
          >
            <p className="font-mono text-xs font-semibold text-brand">{project.key}</p>
            <p className="mt-1 text-base font-semibold text-ink">{project.name}</p>
            <p className="mt-2 text-xs text-muted">
              {project.totalIssues} issues · {project.completionPercentage}% closed
            </p>
          </Link>
        ))}
      </div>
    </>
  );
}

function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <section className="max-w-md rounded-xl border border-line bg-white p-8 text-center">
        <p className="text-sm font-semibold text-brand">404 · Page not found</p>
        <h1 className="mt-3 text-2xl font-semibold">This page is not in the workspace.</h1>
        <p className="mt-2 text-sm text-muted">
          The address may have changed, or the page may not exist.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white"
        >
          Go to DevTrack
        </Link>
      </section>
    </main>
  );
}

function UnauthorizedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <section className="max-w-md rounded-xl border border-line bg-white p-8 text-center">
        <p className="text-sm font-semibold text-red-600">Access restricted</p>
        <h1 className="mt-3 text-2xl font-semibold">You do not have access to this page.</h1>
        <p className="mt-2 text-sm text-muted">
          Your project role does not permit viewing this section.
        </p>
        <Link
          to="/dashboard"
          className="mt-6 inline-flex rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white"
        >
          Back to overview
        </Link>
      </section>
    </main>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <Suspense fallback={<Spinner label="Loading workspace" />}>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route element={<ProtectedLayout />}>
                  <Route element={<AppShell />}>
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/projects" element={<ProjectsPage />} />
                    <Route
                      path="/projects/:projectId/analytics"
                      element={<ProjectAnalyticsPage />}
                    />
                    <Route path="/projects/:projectId" element={<ProjectDetailsPage />} />
                    <Route path="/issues" element={<IssuesPage />} />
                    <Route path="/issues/:issueId" element={<IssueDetailsPage />} />
                    <Route path="/my-tasks" element={<MyTasksPage />} />
                    <Route path="/my-issues" element={<MyIssuesPage />} />
                    <Route
                      path="/my-submissions"
                      element={
                        <RoleGuard allowedRoles={['developer', 'manager']}>
                          <MySubmissionsPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/development-tasks"
                      element={
                        <RoleGuard allowedRoles={['manager']}>
                          <IssuesPage devTasks />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/reported-bugs"
                      element={
                        <RoleGuard allowedRoles={['manager']}>
                          <IssuesPage reportedBugs />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/submissions"
                      element={
                        <RoleGuard allowedRoles={['manager']}>
                          <SubmissionsPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/report-bug"
                      element={
                        <RoleGuard allowedRoles={['tester']}>
                          <ReportBugPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/my-reported-bugs"
                      element={
                        <RoleGuard allowedRoles={['tester']}>
                          <IssuesPage reportedByMe />
                        </RoleGuard>
                      }
                    />
                    <Route path="/rejected-fixes" element={<IssuesPage rejectedFixes />} />
                    <Route path="/board" element={<KanbanBoard />} />
                    <Route
                      path="/testing-queue"
                      element={
                        <RoleGuard allowedRoles={['tester', 'manager']}>
                          <TestingQueuePage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/test-cases"
                      element={
                        <RoleGuard allowedRoles={['tester', 'manager']}>
                          <TestCasesPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/test-history"
                      element={
                        <RoleGuard allowedRoles={['tester', 'manager']}>
                          <TestHistoryPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/approvals"
                      element={
                        <RoleGuard allowedRoles={['manager']}>
                          <ApprovalsPage />
                        </RoleGuard>
                      }
                    />
                    <Route
                      path="/analytics"
                      element={
                        <RoleGuard allowedRoles={['manager']}>
                          <AnalyticsIndexPage />
                        </RoleGuard>
                      }
                    />
                    <Route path="/team" element={<TeamPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                  </Route>
                </Route>
                <Route path="/unauthorized" element={<UnauthorizedPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
