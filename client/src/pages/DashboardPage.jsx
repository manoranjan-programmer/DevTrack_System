import { lazy, Suspense, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  Boxes,
  CalendarClock,
  CheckCircle2,
  CircleAlert,
  ClipboardCheck,
  ExternalLink,
  ListTodo,
  Plus,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, ErrorState, Modal, PageHeader, RoleBadge, Spinner } from '../components/common/Primitives.jsx';
import { useToast } from '../components/common/Toast.jsx';
import IssueForm from '../components/issues/IssueForm.jsx';
import IssueTable, { PriorityLabel, StatusBadge } from '../components/issues/IssueTable.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { getDashboardActivity, getDashboardStats } from '../services/analyticsService.js';
import { getApiErrorMessage } from '../services/api.js';
import {
  createIssue,
  getIssues,
  getManagerSubmissions,
  getMyIssues,
  getTestingQueue,
} from '../services/issueService.js';
import { formatDate } from '../utils/format.js';

const AnalyticsCharts = lazy(() => import('../components/dashboard/AnalyticsCharts.jsx'));

async function loadDashboard(projectId, role) {
  const [stats, assignedResult, activityResult] = await Promise.all([
    getDashboardStats(projectId || undefined),
    role === 'tester'
      ? getTestingQueue({ tab: 'all', ...(projectId ? { projectId } : {}), page: 1, limit: 5 })
      : getMyIssues({ page: 1, limit: 5 }),
    getDashboardActivity({ ...(projectId ? { projectId } : {}), page: 1, limit: 8 }),
  ]);
  return { stats, assigned: assignedResult.data, activities: activityResult.data };
}

function StatCard({ label, value, icon: Icon, tone }) {
  return (
    <div className="rounded-xl border border-line bg-white p-5">
      <div className="flex items-start justify-between">
        <p className="text-sm text-muted">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}>
          <Icon size={18} />
        </span>
      </div>
      <p className="mt-4 text-3xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}

function ActivityItem({ activity }) {
  const projectName = activity.project?.name || 'Project';
  return (
    <li className="flex gap-3 border-b border-slate-100 py-3 last:border-0">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-brand">
        <Activity size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-slate-700">
          <span className="font-medium">{activity.performedBy?.name || 'A team member'}</span>{' '}
          {activity.action.replaceAll('_', ' ')}{' '}
          {activity.issue ? (
            <Link className="font-medium text-brand hover:underline" to={`/issues/${activity.issue._id}`}>
              {activity.issue.issueId}
            </Link>
          ) : null}
          <span className="text-muted"> in {projectName}</span>
        </p>
        <time className="mt-1 block text-xs text-muted">
          {new Date(activity.createdAt).toLocaleString()}
        </time>
      </div>
    </li>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { projects, selectedProjectId, currentRole } = useWorkspace();
  const [submissionStatus, setSubmissionStatus] = useState('');
  const [creatingTask, setCreatingTask] = useState(false);
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['dashboard', user?.id, selectedProjectId, currentRole],
    queryFn: () => loadDashboard(selectedProjectId, currentRole),
    enabled: Boolean(user?.id),
    staleTime: 30_000,
  });

  const submissionsQuery = useQuery({
    queryKey: ['manager-submissions', selectedProjectId, submissionStatus],
    queryFn: () =>
      getManagerSubmissions({
        ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
        ...(submissionStatus ? { status: submissionStatus } : {}),
        limit: 10,
      }),
    enabled: Boolean(user?.id && currentRole === 'manager'),
  });

  const bugsQuery = useQuery({
    queryKey: ['manager-unassigned-bugs', selectedProjectId],
    queryFn: () =>
      getIssues({
        type: 'Bug',
        ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
        limit: 20,
      }),
    enabled: Boolean(user?.id && currentRole === 'manager'),
  });

  const createTaskMutation = useMutation({
    mutationFn: createIssue,
    onSuccess: async (issue) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['issues'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ]);
      setCreatingTask(false);
      notify(`Development task ${issue.issueId} created.`);
    },
    onError: (error) => notify(getApiErrorMessage(error, 'Could not create task.'), 'error'),
  });

  if (query.isLoading) return <Spinner label="Loading your dashboard" />;
  if (query.isError) {
    return (
      <ErrorState message={getApiErrorMessage(query.error, 'Could not load dashboard data.')} />
    );
  }

  const { stats, assigned, activities } = query.data;
  const role = stats.role || currentRole;
  const issueStats = stats.issues;
  const testingStats = stats.testing || {};
  const statusData = stats.charts.status;
  const priorityData = stats.charts.priority;

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title={`Good to see you, ${user?.name?.split(' ')[0] || 'there'}`}
        description={
          <span className="inline-flex items-center gap-2">
            <span>Role-aware snapshot of your projects, issues, and QA progress.</span>
            <RoleBadge role={role} />
          </span>
        }
        action={
          <div className="flex flex-wrap gap-2">
            {role === 'tester' && (
              <>
                <Link
                  to="/report-bug"
                  className="inline-flex items-center gap-2 rounded-lg border border-purple-200 bg-purple-50 px-4 py-2.5 text-sm font-medium text-purple-700 hover:bg-purple-100"
                >
                  Report Bug
                </Link>
                <Link
                  to="/testing-queue"
                  className="inline-flex items-center gap-2 rounded-lg bg-purple-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-purple-800"
                >
                  Testing Queue <ArrowRight size={16} />
                </Link>
              </>
            )}
            {role === 'manager' && (
              <Button onClick={() => setCreatingTask(true)}>
                <Plus size={16} /> Create Development Task
              </Button>
            )}
            {role === 'manager' && issueStats.verifiedIssues > 0 && (
              <Link
                to="/approvals"
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 hover:bg-emerald-100"
              >
                Final Approval ({issueStats.verifiedIssues})
              </Link>
            )}
            <Link
              to="/board"
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium hover:bg-slate-50"
            >
              Open board <ArrowRight size={16} />
            </Link>
          </div>
        }
      />

      {role === 'manager' && (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
          <StatCard label="Active projects" value={stats.projects.totalManaged} icon={Boxes} tone="bg-blue-50 text-brand" />
          <StatCard label="Development tasks" value={issueStats.totalDevTasks ?? 0} icon={ListTodo} tone="bg-slate-100 text-slate-700" />
          <StatCard label="Tasks in progress" value={issueStats.inProgressIssues ?? 0} icon={Activity} tone="bg-violet-50 text-violet-700" />
          <StatCard label="Awaiting testing" value={(issueStats.readyForTestingIssues ?? 0) + (issueStats.testingIssues ?? 0)} icon={ClipboardCheck} tone="bg-purple-50 text-purple-700" />
          <StatCard label="Unresolved bugs" value={issueStats.reportedBugs ?? 0} icon={CircleAlert} tone="bg-rose-50 text-rose-700" />
          <StatCard label="Pending approvals" value={issueStats.verifiedIssues ?? 0} icon={ShieldCheck} tone="bg-emerald-50 text-emerald-700" />
        </section>
      )}

      {role === 'developer' && (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
          <StatCard label="Assigned tasks" value={issueStats.assignedTasksCount ?? 0} icon={ListTodo} tone="bg-blue-50 text-brand" />
          <StatCard label="Tasks in progress" value={issueStats.inProgressAssigned} icon={Activity} tone="bg-violet-50 text-violet-700" />
          <StatCard label="Submitted tasks" value={issueStats.submittedForTestingAssigned ?? 0} icon={ClipboardCheck} tone="bg-indigo-50 text-indigo-700" />
          <StatCard label="Assigned bugs" value={issueStats.assignedBugsCount ?? 0} icon={CircleAlert} tone="bg-rose-50 text-rose-700" />
          <StatCard label="Rejected fixes" value={issueStats.reopenedAssigned ?? 0} icon={RotateCcw} tone="bg-amber-50 text-amber-700" />
          <StatCard label="Completed work" value={issueStats.resolvedAssigned ?? 0} icon={CheckCircle2} tone="bg-green-50 text-green-700" />
        </section>
      )}

      {role === 'tester' && (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
          <StatCard label="Pending testing" value={testingStats.readyForTesting ?? 0} icon={ListTodo} tone="bg-indigo-50 text-indigo-700" />
          <StatCard label="Tests in progress" value={testingStats.underTesting ?? 0} icon={Activity} tone="bg-amber-50 text-amber-700" />
          <StatCard label="Passed executions" value={testingStats.myExecutions?.passedCount ?? testingStats.passedCount ?? 0} icon={CheckCircle2} tone="bg-green-50 text-green-700" />
          <StatCard label="Failed executions" value={testingStats.myExecutions?.failedCount ?? testingStats.failedCount ?? 0} icon={CircleAlert} tone="bg-red-50 text-red-600" />
          <StatCard label="Reported bugs" value={issueStats.reportedByMe ?? 0} icon={CircleAlert} tone="bg-blue-50 text-brand" />
          <StatCard label="Pending retests" value={testingStats.reopenedCount ?? 0} icon={RotateCcw} tone="bg-rose-50 text-rose-700" />
        </section>
      )}

      <Suspense
        fallback={
          <div className="mt-6 grid gap-5 xl:grid-cols-2">
            <div className="h-72 animate-pulse rounded-xl bg-white" />
            <div className="h-72 animate-pulse rounded-xl bg-white" />
          </div>
        }
      >
        <AnalyticsCharts
          statusData={statusData}
          priorityData={priorityData}
          totalIssues={issueStats.totalIssues}
          trends={stats.charts.trends}
          workload={role === 'tester' ? stats.charts.testerWorkload : stats.charts.developerWorkload || stats.charts.workload}
        />
      </Suspense>

      <div className="mt-6 grid gap-5 xl:grid-cols-2">
        <section className="rounded-xl border border-line bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">
                {role === 'tester' ? 'Assigned testing tasks' : 'Assigned to you'}
              </h2>
              <p className="mt-1 text-xs text-muted">
                {role === 'tester'
                  ? 'Issues awaiting your QA verification'
                  : 'Your next pieces of work'}
              </p>
            </div>
            <Link
              to={role === 'tester' ? '/testing-queue' : '/my-issues'}
              className="text-xs font-medium text-brand hover:underline"
            >
              View all
            </Link>
          </div>
          {assigned.length ? (
            <IssueTable issues={assigned.slice(0, 5)} />
          ) : (
            <p className="rounded-lg bg-slate-50 p-8 text-center text-sm text-muted">
              No issues are currently assigned to you.
            </p>
          )}
        </section>

        <section className="rounded-xl border border-line bg-white p-5">
          <h2 className="font-semibold">
            {role === 'developer' ? 'Recent tester feedback & activity' : 'Recent activity'}
          </h2>
          {role === 'developer' && stats.recentTesterFeedback?.length > 0 && (
            <ul className="mt-3 space-y-2 border-b border-slate-100 pb-4">
              {stats.recentTesterFeedback.map((item) => (
                <li key={item._id} className="rounded-lg bg-purple-50/70 p-3 text-xs">
                  <Link
                    to={`/issues/${item._id}`}
                    className="font-mono font-semibold text-purple-800 hover:underline"
                  >
                    {item.issueId} · {item.title}
                  </Link>
                  <p className="mt-1 text-slate-700">{item.testingFeedback}</p>
                </li>
              ))}
            </ul>
          )}
          {activities.length ? (
            <ul className="mt-2">
              {activities.map((activity) => (
                <ActivityItem key={activity._id} activity={activity} />
              ))}
            </ul>
          ) : (
            <p className="py-8 text-center text-sm text-muted">No recent project activity.</p>
          )}
        </section>
      </div>

      {role === 'manager' && (
        <section className="mt-6 grid gap-5 xl:grid-cols-2">
          <div className="rounded-xl border border-line bg-white p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold">Unassigned Bugs</h2>
                <p className="mt-1 text-xs text-muted">
                  Tester-reported defects waiting for developer & tester assignment
                </p>
              </div>
              <Link to="/issues?type=Bug" className="text-xs font-medium text-brand hover:underline">
                All bugs
              </Link>
            </div>
            {(() => {
              const unassignedBugs = (bugsQuery.data?.data ?? []).filter(
                (b) => !b.assignedDeveloper && !b.assignedTo && b.status !== 'Closed',
              );
              if (bugsQuery.isLoading) return <Spinner label="Loading bugs" />;
              if (unassignedBugs.length === 0) {
                return (
                  <p className="rounded-lg bg-slate-50 p-6 text-center text-sm text-muted">
                    All reported bugs have assigned developers.
                  </p>
                );
              }
              return (
                <ul className="divide-y divide-slate-100">
                  {unassignedBugs.slice(0, 5).map((bug) => (
                    <li key={bug._id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                      <div className="min-w-0 flex-1">
                        <Link to={`/issues/${bug._id}`} className="font-mono text-xs font-semibold text-brand hover:underline">
                          {bug.issueId}
                        </Link>
                        <p className="truncate font-medium text-ink">{bug.title}</p>
                        <p className="text-xs text-muted">
                          {bug.affectedModule || bug.project?.key} · {bug.severity || bug.priority}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <PriorityLabel priority={bug.priority} />
                        <Link
                          to={`/issues/${bug._id}`}
                          className="rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-brand hover:bg-blue-50"
                        >
                          Assign
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              );
            })()}
          </div>

          <div className="rounded-xl border border-line bg-white p-5">
            <h2 className="font-semibold">Testing Progress</h2>
            <p className="mt-1 text-xs text-muted">QA verification status across managed projects</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              {[
                ['Ready for Testing', issueStats.readyForTestingIssues ?? 0, 'text-indigo-700'],
                ['Under Testing', issueStats.testingIssues ?? 0, 'text-amber-700'],
                ['Verified', issueStats.verifiedIssues ?? 0, 'text-emerald-700'],
                ['Reopened', issueStats.reopenedIssues ?? 0, 'text-rose-700'],
                ['Closed', issueStats.closedIssues ?? 0, 'text-slate-700'],
                ['Pass Rate', `${testingStats.passRate ?? 0}%`, 'text-brand'],
              ].map(([label, val, tone]) => (
                <div key={label} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className={`mt-1 text-xl font-semibold ${tone}`}>{val}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}

      {role === 'manager' && (
        <section className="mt-6 rounded-xl border border-line bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Development Submissions</h2>
              <p className="mt-1 text-xs text-muted">
                Submitted features and bug fixes awaiting or undergoing QA testing
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['', 'Ready for Testing', 'Testing', 'Verified', 'Reopened', 'Closed'].map(
                (statusOpt) => (
                  <button
                    key={statusOpt || 'all'}
                    type="button"
                    onClick={() => setSubmissionStatus(statusOpt)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                      submissionStatus === statusOpt
                        ? 'bg-brand text-white'
                        : 'border border-line bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {statusOpt || 'All'}
                  </button>
                ),
              )}
            </div>
          </div>

          {submissionsQuery.isLoading ? (
            <Spinner label="Loading submissions" />
          ) : (submissionsQuery.data?.data?.length ?? 0) === 0 ? (
            <p className="rounded-lg bg-slate-50 p-6 text-center text-sm text-muted">
              No development submissions match this filter yet.
            </p>
          ) : (
            <div className="space-y-3">
              {submissionsQuery.data.data.map((item) => {
                const dev = item.assignedDeveloper || item.assignedTo;
                const latestSub = item.submissions?.[0];
                const appUrl = item.testingAppUrl || item.project?.testingUrl;
                const tc = item.testCaseSummary || { total: 0, passed: 0, failed: 0 };
                return (
                  <article key={item._id} className="rounded-xl border border-line p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/issues/${item._id}`}
                            className="font-mono text-xs font-semibold text-brand hover:underline"
                          >
                            {item.issueId}
                          </Link>
                          <StatusBadge status={item.status} />
                          <span className="text-xs text-muted">{item.project?.name}</span>
                        </div>
                        <Link
                          to={`/issues/${item._id}`}
                          className="mt-1 block text-sm font-semibold text-ink hover:text-brand"
                        >
                          {item.title}
                        </Link>
                      </div>
                      <div className="text-right text-xs text-muted">
                        <p>
                          Submitted{' '}
                          {item.submittedForTestingAt
                            ? new Date(item.submittedForTestingAt).toLocaleString()
                            : '—'}
                        </p>
                        <p className="mt-0.5">
                          Attempt #{item.testAttempt} · Tests: {tc.passed}/{tc.total} passed
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 grid gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2">
                      <div>
                        <span className="font-semibold text-slate-700">Developer:</span>{' '}
                        {dev?.name || 'Unassigned'} ·{' '}
                        <span className="font-semibold text-slate-700">Tester:</span>{' '}
                        {item.assignedTester?.name || 'Unassigned'}
                        <p className="mt-1.5 text-slate-600">
                          <strong>Summary:</strong> {latestSub?.implementationSummary || item.resolutionNotes}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-600">
                          <strong>Testing instructions:</strong>{' '}
                          {latestSub?.testingInstructions || item.testingInstructions || '—'}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-3">
                          {appUrl && (
                            <a
                              href={appUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
                            >
                              App Testing URL <ExternalLink size={12} />
                            </a>
                          )}
                          {(latestSub?.prUrl || item.prUrl) && (
                            <a
                              href={latestSub?.prUrl || item.prUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-slate-700 hover:underline"
                            >
                              GitHub URL <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {stats.projects.progress.length > 0 && (
        <section className="mt-6 rounded-xl border border-line bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Project Progress</h2>
              <p className="mt-1 text-xs text-muted">Calculated from closed development tasks</p>
            </div>
            <Link to="/projects" className="text-xs font-medium text-brand hover:underline">
              All projects
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {stats.projects.progress.slice(0, 5).map((project) => (
              <Link
                key={project.projectId}
                to={`/projects/${project.projectId}`}
                className="flex flex-wrap items-center gap-3 py-3 hover:text-brand"
              >
                <span className="min-w-32 flex-1 text-sm font-medium">
                  {project.name}{' '}
                  <span className="ml-1 font-mono text-xs text-muted">{project.key}</span>
                </span>
                <span className="text-xs text-muted">
                  {project.closedIssues ?? project.resolvedIssues}/{project.totalIssues} closed
                </span>
                <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{ width: `${project.completionPercentage}%` }}
                  />
                </div>
                <span className="w-10 text-right text-xs text-muted">
                  {project.completionPercentage}%
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mt-6 rounded-xl border border-line bg-white p-5">
        <div className="flex items-center gap-2">
          <CalendarClock size={17} className="text-brand" />
          <h2 className="font-semibold">Upcoming deadlines</h2>
        </div>
        {stats.upcomingDeadlines.length ? (
          <ul className="mt-3 divide-y divide-slate-100">
            {stats.upcomingDeadlines.map((issue) => (
              <li key={issue._id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <Link to={`/issues/${issue._id}`} className="min-w-40 flex-1 font-medium hover:text-brand">
                  {issue.issueId} · {issue.title}
                </Link>
                <span className="text-xs text-muted">{issue.project?.name}</span>
                <span className="text-xs font-medium text-slate-600">
                  {formatDate(issue.deadline)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">No upcoming deadlines.</p>
        )}
      </section>

      {creatingTask && (
        <Modal title="Create Development Task" onClose={() => setCreatingTask(false)}>
          <IssueForm
            projects={projects}
            initialValues={selectedProjectId ? { projectId: selectedProjectId, type: 'Task' } : { type: 'Task' }}
            onCancel={() => setCreatingTask(false)}
            submitting={createTaskMutation.isPending}
            onSubmit={(values) => createTaskMutation.mutate(values)}
          />
        </Modal>
      )}
    </>
  );
}
