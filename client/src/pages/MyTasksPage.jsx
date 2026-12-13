import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, MessageSquareWarning, Play, Send } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  EmptyState,
  ErrorState,
  Modal,
  PageHeader,
  Spinner,
} from '../components/common/Primitives.jsx';
import { useToast } from '../components/common/Toast.jsx';
import { PriorityLabel, StatusBadge } from '../components/issues/IssueTable.jsx';
import ResolutionNoteDialog from '../components/issues/ResolutionNoteDialog.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { getApiErrorMessage } from '../services/api.js';
import { getMyIssues, updateIssueStatus } from '../services/issueService.js';
import { formatDate } from '../utils/format.js';
import { ALL_ISSUE_STATUSES } from '../utils/lifecycle.js';

export default function MyTasksPage() {
  const { selectedProjectId } = useWorkspace();
  const [statusFilter, setStatusFilter] = useState('');
  const [submittingTask, setSubmittingTask] = useState(null);
  const [viewingSubmission, setViewingSubmission] = useState(null);
  const [viewingFeedback, setViewingFeedback] = useState(null);
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const tasksQuery = useQuery({
    queryKey: ['my-tasks', { projectId: selectedProjectId || '', status: statusFilter }],
    queryFn: () =>
      getMyIssues({
        category: 'tasks',
        role: 'developer',
        ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        limit: 50,
      }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status, extra }) => updateIssueStatus(id, status, extra),
    onSuccess: async (updated) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['my-issues'] }),
        queryClient.invalidateQueries({ queryKey: ['issues'] }),
        queryClient.invalidateQueries({ queryKey: ['my-submissions'] }),
        queryClient.invalidateQueries({ queryKey: ['testing-queue'] }),
        queryClient.invalidateQueries({ queryKey: ['manager-submissions'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
      ]);
      setSubmittingTask(null);
      notify(`${updated.issueId} moved to ${updated.status}.`);
    },
    onError: (error) => notify(getApiErrorMessage(error), 'error'),
  });

  const tasks = tasksQuery.data?.data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Developer Workspace"
        title="My Tasks"
        description="Manage your assigned development tasks."
        action={
          <select
            aria-label="Filter tasks by status"
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="">All statuses</option>
            {ALL_ISSUE_STATUSES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        }
      />

      {tasksQuery.isLoading ? (
        <Spinner label="Loading your development tasks..." />
      ) : tasksQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(tasksQuery.error)}
          onRetry={() => tasksQuery.refetch()}
        />
      ) : tasks.length === 0 ? (
        <EmptyState
          title="No development tasks assigned"
          description="Development tasks assigned to you by a manager will appear here."
        />
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => {
            const canStart = task.status === 'Assigned' || task.status === 'Reopened';
            const canSubmit = task.status === 'In Progress';
            const hasSubmission =
              Boolean(task.latestSubmission) ||
              ['Ready for Testing', 'Testing', 'Verified', 'Closed'].includes(task.status);
            const hasFeedback = Boolean(task.testingFeedback);

            return (
              <div key={task._id} className="rounded-xl border border-line bg-white p-4 shadow-sm">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        className="font-mono text-xs font-semibold text-blue-600 hover:underline"
                        to={`/issues/${task._id}`}
                      >
                        {task.issueId}
                      </Link>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {task.type}
                      </span>
                      <StatusBadge status={task.status} />
                      <PriorityLabel priority={task.priority} />
                    </div>

                    <div>
                      <Link
                        className="text-base font-semibold text-slate-900 hover:text-blue-700"
                        to={`/issues/${task._id}`}
                      >
                        {task.title}
                      </Link>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">{task.description}</p>
                    </div>

                    {task.acceptanceCriteria && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Acceptance Criteria
                        </p>
                        <p className="mt-0.5 whitespace-pre-wrap text-xs text-slate-700">
                          {task.acceptanceCriteria}
                        </p>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                      <span>
                        Project:{' '}
                        <strong className="font-medium text-slate-800">
                          {task.project?.name || '—'}
                        </strong>
                      </span>
                      <span>
                        Assigned Tester:{' '}
                        <strong className="font-medium text-slate-800">
                          {task.assignedTester?.name || 'Unassigned'}
                        </strong>
                      </span>
                      <span>
                        Deadline:{' '}
                        <strong className="font-medium text-slate-800">
                          {formatDate(task.deadline)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {canStart && (
                      <Button
                        size="sm"
                        loading={statusMutation.isPending}
                        onClick={() =>
                          statusMutation.mutate({
                            id: task._id,
                            status: 'In Progress',
                          })
                        }
                      >
                        <Play size={14} /> Start Working
                      </Button>
                    )}

                    {canSubmit && (
                      <Button size="sm" onClick={() => setSubmittingTask(task)}>
                        <Send size={14} /> Submit for Testing
                      </Button>
                    )}

                    {hasSubmission && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setViewingSubmission(task)}
                      >
                        <Eye size={14} /> View Submission
                      </Button>
                    )}

                    {hasFeedback && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setViewingFeedback(task)}
                      >
                        <MessageSquareWarning size={14} /> View Testing Feedback
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {submittingTask && (
        <ResolutionNoteDialog
          mode="resolution"
          initialValue={submittingTask.resolutionNotes || ''}
          projectTestingUrl={submittingTask.project?.testingAppUrl || ''}
          initialPrUrl={submittingTask.prUrl || ''}
          submitting={statusMutation.isPending}
          onCancel={() => setSubmittingTask(null)}
          onSubmit={(payload) =>
            statusMutation.mutate({
              id: submittingTask._id,
              status: 'Ready for Testing',
              extra: payload,
            })
          }
        />
      )}

      {viewingSubmission && (
        <Modal
          onClose={() => setViewingSubmission(null)}
          title={`${viewingSubmission.issueId} — Submission Details`}
        >
          <div className="space-y-3 text-sm">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Implementation Summary
              </p>
              <p className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                {viewingSubmission.latestSubmission?.implementationSummary ||
                  viewingSubmission.resolutionNotes ||
                  'No implementation summary recorded.'}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Testing Instructions
              </p>
              <p className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                {viewingSubmission.latestSubmission?.testingInstructions ||
                  'No testing instructions provided.'}
              </p>
            </div>
            <div className="grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
              <div>
                <span className="font-semibold text-slate-800">Submitted At: </span>
                {formatDate(
                  viewingSubmission.latestSubmission?.submittedAt ||
                    viewingSubmission.submittedForTestingAt,
                )}
              </div>
              <div>
                <span className="font-semibold text-slate-800">Status: </span>
                {viewingSubmission.status}
              </div>
            </div>
            {(viewingSubmission.latestSubmission?.testingAppUrl ||
              viewingSubmission.latestSubmission?.githubUrl) && (
              <div className="flex flex-wrap gap-3 pt-1 text-xs">
                {viewingSubmission.latestSubmission?.testingAppUrl && (
                  <a
                    className="font-medium text-blue-600 hover:underline"
                    href={viewingSubmission.latestSubmission.testingAppUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    Open Application URL
                  </a>
                )}
                {viewingSubmission.latestSubmission?.githubUrl && (
                  <a
                    className="font-medium text-blue-600 hover:underline"
                    href={viewingSubmission.latestSubmission.githubUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    View GitHub PR / Commit
                  </a>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Link
                className="inline-flex items-center rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                to={`/issues/${viewingSubmission._id}`}
              >
                Open Full Task Details
              </Link>
              <Button size="sm" variant="secondary" onClick={() => setViewingSubmission(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {viewingFeedback && (
        <Modal
          onClose={() => setViewingFeedback(null)}
          title={`${viewingFeedback.issueId} — Testing Feedback`}
        >
          <div className="space-y-3 text-sm">
            <p className="whitespace-pre-wrap rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {viewingFeedback.testingFeedback || 'No tester feedback recorded yet.'}
            </p>
            <div className="flex justify-end gap-2">
              <Link
                className="inline-flex items-center rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                to={`/issues/${viewingFeedback._id}`}
              >
                Open Task Details
              </Link>
              <Button size="sm" variant="secondary" onClick={() => setViewingFeedback(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
