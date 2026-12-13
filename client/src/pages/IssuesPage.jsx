import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, Plus, Search, Send, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, EmptyState, ErrorState, Modal, PageHeader, Spinner } from '../components/common/Primitives.jsx';
import { useToast } from '../components/common/Toast.jsx';
import IssueForm from '../components/issues/IssueForm.jsx';
import IssueTable, { PriorityLabel, StatusBadge } from '../components/issues/IssueTable.jsx';
import ResolutionNoteDialog from '../components/issues/ResolutionNoteDialog.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { getApiErrorMessage } from '../services/api.js';
import { createIssue, getIssues, getMyIssues, updateIssueStatus } from '../services/issueService.js';
import { getProjectMembers, getProjects } from '../services/projectService.js';
import { formatDate } from '../utils/format.js';
import { ALL_ISSUE_STATUSES } from '../utils/lifecycle.js';

const priorities = ['Low', 'Medium', 'High', 'Critical'];
const types = ['Bug', 'Feature Request', 'Improvement', 'Task'];

export default function IssuesPage({
  mine = false,
  reportBug = false,
  rejectedFixes = false,
  reportedByMe = false,
  devTasks = false,
  reportedBugs = false,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [creating, setCreating] = useState(reportBug);
  const [submittingIssue, setSubmittingIssue] = useState(null);
  const { selectedProjectId, currentRole } = useWorkspace();
  const canCreateIssue =
    !reportedByMe &&
    !reportedBugs &&
    (currentRole === 'tester' || (!reportBug && currentRole === 'manager'));

  useEffect(() => {
    if (reportBug) setCreating(true);
  }, [reportBug]);

  const page = Number(searchParams.get('page') || 1);
  const status = rejectedFixes ? 'Reopened' : searchParams.get('status') || '';
  const priority = searchParams.get('priority') || '';
  const type = searchParams.get('type') || '';
  const projectId = searchParams.get('projectId') || selectedProjectId || '';
  const overdue = searchParams.get('overdue') || '';
  const assignedTo = searchParams.get('assignedTo') || '';
  const sortBy = searchParams.get('sortBy') || 'createdAt';
  const sortOrder = searchParams.get('sortOrder') || 'desc';

  const queryClient = useQueryClient();
  const { notify } = useToast();

  useEffect(() => {
    setSearch(searchParams.get('search') || '');
  }, [searchParams]);

  const projectsQuery = useQuery({
    queryKey: ['projects', { limit: 50 }],
    queryFn: () => getProjects({ limit: 50 }),
  });
  const projectIds = (projectsQuery.data?.data ?? []).map((project) => project._id).sort();

  const membersQuery = useQuery({
    queryKey: ['issue-filter-members', projectIds],
    queryFn: async () => {
      const groups = await Promise.all(projectIds.map((id) => getProjectMembers(id)));
      const assignees = groups
        .flat()
        .filter((member) => member.role === 'developer' || member.role === 'tester');
      return [
        ...new Map(
          assignees.map((member) => [member.user.id || member.user._id, member.user]),
        ).values(),
      ];
    },
    enabled: !mine && !rejectedFixes && projectIds.length > 0,
  });

  const filters = useMemo(
    () => ({
      page,
      limit: 20,
      sortBy,
      sortOrder,
      ...(searchParams.get('search') ? { search: searchParams.get('search') } : {}),
      ...(status ? { status } : {}),
      ...(reportedByMe ? { reportedBy: 'me', type: 'Bug' } : {}),
      ...(reportedBugs ? { type: 'Bug' } : {}),
      ...(!mine && !rejectedFixes && priority ? { priority } : {}),
      ...(!mine && !rejectedFixes && !reportedByMe && !reportedBugs && type ? { type } : {}),
      ...(!mine && !rejectedFixes && projectId ? { projectId } : {}),
      ...(!mine && !rejectedFixes && assignedTo ? { assignedTo } : {}),
      ...(!mine && !rejectedFixes && overdue ? { overdue } : {}),
    }),
    [
      assignedTo,
      mine,
      overdue,
      page,
      priority,
      projectId,
      rejectedFixes,
      reportedBugs,
      reportedByMe,
      searchParams,
      sortBy,
      sortOrder,
      status,
      type,
    ],
  );

  const mineFilters = useMemo(
    () => ({
      page,
      limit: 20,
      ...(status ? { status } : {}),
      ...(rejectedFixes ? { role: 'developer' } : {}),
    }),
    [page, rejectedFixes, status],
  );

  const isMyMode = mine || rejectedFixes;
  const issuesQuery = useQuery({
    queryKey: ['issues', filters],
    queryFn: () => getIssues(filters),
    enabled: !isMyMode,
  });
  const myIssuesQuery = useQuery({
    queryKey: ['my-issues', mineFilters],
    queryFn: () => getMyIssues(mineFilters),
    enabled: isMyMode,
  });

  const createMutation = useMutation({
    mutationFn: createIssue,
    onSuccess: async (issue) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['issues'] }),
        queryClient.invalidateQueries({ queryKey: ['my-issues'] }),
        queryClient.invalidateQueries({ queryKey: ['testing-queue'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['project-analytics'] }),
      ]);
      setCreating(false);
      notify(`${issue.issueId} created.`);
    },
    onError: (error) => notify(getApiErrorMessage(error, 'Could not create issue.'), 'error'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ issueId, status, ...extra }) => updateIssueStatus(issueId, status, extra),
    onSuccess: async (updated) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-issues'] }),
        queryClient.invalidateQueries({ queryKey: ['issues'] }),
        queryClient.invalidateQueries({ queryKey: ['testing-queue'] }),
        queryClient.invalidateQueries({ queryKey: ['manager-submissions'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
      ]);
      setSubmittingIssue(null);
      notify(`${updated.issueId} moved to ${updated.status}.`);
    },
    onError: (error) => notify(getApiErrorMessage(error), 'error'),
  });

  const activeQuery = isMyMode ? myIssuesQuery : issuesQuery;

  function updateFilter(key, value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    setSearchParams(next);
  }

  function submitSearch(event) {
    event.preventDefault();
    updateFilter('search', search.trim());
  }

  const eyebrow = reportedBugs
    ? 'Quality Assurance'
    : devTasks
      ? 'Manager Workspace'
      : reportedByMe
        ? 'Quality Assurance'
        : rejectedFixes
          ? 'Developer Fixes'
          : mine
            ? 'Personal workspace'
            : 'Work tracking';
  const title = reportedBugs
    ? 'Reported Bugs'
    : devTasks
      ? 'Development Tasks'
      : reportedByMe
        ? 'My Reported Bugs'
        : rejectedFixes
          ? 'Rejected Fixes'
          : mine
            ? 'My Tasks'
            : 'All issues';
  const description = reportedBugs
    ? 'Review bugs reported by project testers and assign them to developers.'
    : devTasks
      ? 'Create and assign feature development tasks, improvements, and engineering work.'
      : reportedByMe
        ? 'Track bugs you reported across your projects.'
        : rejectedFixes
          ? 'Reopened issues returned from QA testing that need another fix attempt.'
          : mine
            ? 'Start assigned development tasks and bugs, and submit completed work for QA testing.'
            : 'Search, filter, and follow issues across your projects.';

  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description={description}
        action={
          !isMyMode &&
          canCreateIssue && (
            <Button onClick={() => setCreating(true)}>
              <Plus size={17} />{' '}
              {reportBug || currentRole === 'tester'
                ? 'Report bug'
                : currentRole === 'manager'
                  ? 'Create Development Task'
                  : 'New issue'}
            </Button>
          )
        }
      />

      {!rejectedFixes && (
        <section className="mb-5 flex flex-wrap items-center gap-2">
          {!isMyMode && (
            <form className="relative min-w-[220px] flex-1 sm:max-w-sm" onSubmit={submitSearch}>
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <label className="sr-only" htmlFor="issue-search">
                Search by title or issue ID
              </label>
              <input
                id="issue-search"
                className="field-control pl-9"
                placeholder="Search title or ID..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </form>
          )}
          <SlidersHorizontal size={17} className="ml-1 text-muted" />
          <select
            aria-label="Filter by status"
            className="filter-control"
            value={status}
            onChange={(event) => updateFilter('status', event.target.value)}
          >
            <option value="">All statuses</option>
            {ALL_ISSUE_STATUSES.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          {!isMyMode && (
            <>
              <select
                aria-label="Filter by priority"
                className="filter-control"
                value={priority}
                onChange={(event) => updateFilter('priority', event.target.value)}
              >
                <option value="">All priorities</option>
                {priorities.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
              <select
                aria-label="Filter by type"
                className="filter-control"
                value={type}
                onChange={(event) => updateFilter('type', event.target.value)}
              >
                <option value="">All types</option>
                {types.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
              <select
                aria-label="Filter by project"
                className="filter-control"
                value={projectId}
                onChange={(event) => updateFilter('projectId', event.target.value)}
              >
                <option value="">All projects</option>
                {projectsQuery.data?.data?.map((project) => (
                  <option key={project._id} value={project._id}>
                    {project.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by assignee"
                className="filter-control"
                value={assignedTo}
                onChange={(event) => updateFilter('assignedTo', event.target.value)}
              >
                <option value="">All assignees</option>
                {membersQuery.data?.map((member) => (
                  <option key={member.id || member._id} value={member.id || member._id}>
                    {member.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter overdue issues"
                className="filter-control"
                value={overdue}
                onChange={(event) => updateFilter('overdue', event.target.value)}
              >
                <option value="">Any deadline</option>
                <option value="true">Overdue</option>
                <option value="false">Not overdue</option>
              </select>
              <select
                aria-label="Sort issues by"
                className="filter-control"
                value={sortBy}
                onChange={(event) => updateFilter('sortBy', event.target.value)}
              >
                <option value="createdAt">Creation date</option>
                <option value="priority">Priority</option>
                <option value="deadline">Deadline</option>
              </select>
              <button
                type="button"
                className="filter-control"
                aria-label={`Sort ${sortOrder === 'desc' ? 'ascending' : 'descending'}`}
                onClick={() => updateFilter('sortOrder', sortOrder === 'desc' ? 'asc' : 'desc')}
              >
                {sortOrder === 'desc' ? 'Descending' : 'Ascending'}
              </button>
            </>
          )}
        </section>
      )}

      {activeQuery.isLoading ? (
        <Spinner label="Loading issues" />
      ) : activeQuery.isError ? (
        <ErrorState message={getApiErrorMessage(activeQuery.error, 'Could not load issues.')} />
      ) : null}

      {!activeQuery.isLoading && !activeQuery.isError && activeQuery.data?.data?.length === 0 && (
        <EmptyState
          title={
            rejectedFixes
              ? 'No rejected fixes'
              : mine
                ? 'No assigned issues'
                : 'No issues found'
          }
          description={
            rejectedFixes
              ? 'Great work — none of your fixes are currently reopened.'
              : mine
                ? 'When a project manager assigns work to you, it will appear here.'
                : 'Try adjusting your filters or create an issue to get started.'
          }
          action={
            !isMyMode &&
            canCreateIssue && (
              <Button onClick={() => setCreating(true)}>
                <Plus size={16} /> Create an issue
              </Button>
            )
          }
        />
      )}

      {!activeQuery.isLoading && !activeQuery.isError && activeQuery.data?.data?.length > 0 && (
        <>
          {mine ? (
            <div className="space-y-3">
              {activeQuery.data.data.map((issue) => {
                const canStart = issue.status === 'Assigned' || issue.status === 'Reopened';
                const canSubmit = issue.status === 'In Progress';
                return (
                  <article
                    key={issue._id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-white p-4 sm:p-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/issues/${issue._id}`}
                          className="font-mono text-xs font-semibold text-brand hover:underline"
                        >
                          {issue.issueId}
                        </Link>
                        <StatusBadge status={issue.status} />
                        <PriorityLabel priority={issue.priority} />
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                          {issue.type}
                        </span>
                      </div>
                      <Link
                        to={`/issues/${issue._id}`}
                        className="mt-1.5 block text-sm font-semibold text-ink hover:text-brand"
                      >
                        {issue.title}
                      </Link>
                      <p className="mt-1 text-xs text-muted">
                        {issue.project?.name} · Deadline: {formatDate(issue.deadline)}
                        {issue.assignedTester ? ` · Tester: ${issue.assignedTester.name}` : ''}
                      </p>
                      {issue.testingFeedback && (
                        <p className="mt-2 rounded bg-rose-50 px-3 py-1.5 text-xs text-rose-800">
                          <strong>Tester feedback:</strong> {issue.testingFeedback}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canStart && (
                        <Button
                          variant="secondary"
                          disabled={statusMutation.isPending}
                          onClick={() =>
                            statusMutation.mutate({ issueId: issue._id, status: 'In Progress' })
                          }
                        >
                          <Play size={14} /> Start Working
                        </Button>
                      )}
                      {canSubmit && (
                        <Button
                          disabled={statusMutation.isPending}
                          onClick={() => setSubmittingIssue(issue)}
                        >
                          <Send size={14} /> Submit for Testing
                        </Button>
                      )}
                      <Link
                        to={`/issues/${issue._id}`}
                        className="rounded-lg border border-line px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Details
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <IssueTable issues={activeQuery.data.data} />
          )}
          <div className="mt-4 flex items-center justify-between text-sm text-muted">
            <span>{activeQuery.data.pagination.total} issues</span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                disabled={page <= 1}
                onClick={() => updateFilter('page', String(page - 1))}
              >
                Previous
              </Button>
              <span>
                Page {page} of {Math.max(1, activeQuery.data.pagination.pages)}
              </span>
              <Button
                variant="secondary"
                disabled={page >= activeQuery.data.pagination.pages}
                onClick={() => updateFilter('page', String(page + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      {creating && (
        <Modal title={reportBug ? 'Report a bug' : 'Create Development Task'} onClose={() => setCreating(false)}>
          <IssueForm
            projects={projectsQuery.data?.data ?? []}
            bugOnly={reportBug}
            initialValues={{
              ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
              ...(reportBug ? { type: 'Bug' } : {}),
            }}
            onCancel={() => setCreating(false)}
            submitting={createMutation.isPending}
            onSubmit={(values) => createMutation.mutate(values)}
          />
        </Modal>
      )}
      {submittingIssue && (
        <ResolutionNoteDialog
          mode="resolution"
          initialValue={submittingIssue.resolutionNotes || ''}
          projectTestingUrl={
            submittingIssue.testingAppUrl || submittingIssue.project?.testingUrl || ''
          }
          initialPrUrl={submittingIssue.prUrl || ''}
          submitting={statusMutation.isPending}
          onCancel={() => setSubmittingIssue(null)}
          onSubmit={(values) =>
            statusMutation.mutate({
              issueId: submittingIssue._id,
              status: 'Ready for Testing',
              ...values,
            })
          }
        />
      )}
    </>
  );
}
