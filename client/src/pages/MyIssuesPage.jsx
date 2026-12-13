import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, MessageSquareWarning, Play, Send } from 'lucide-react';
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

export default function MyIssuesPage() {
  const { selectedProjectId } = useWorkspace();
  const [statusFilter, setStatusFilter] = useState('');
  const [submittingBug, setSubmittingBug] = useState(null);
  const [viewingFeedback, setViewingFeedback] = useState(null);
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const bugsQuery = useQuery({
    queryKey: ['my-bug-issues', { projectId: selectedProjectId || '', status: statusFilter }],
    queryFn: () =>
      getMyIssues({
        category: 'bugs',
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
        queryClient.invalidateQueries({ queryKey: ['my-bug-issues'] }),
        queryClient.invalidateQueries({ queryKey: ['my-tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['issues'] }),
        queryClient.invalidateQueries({ queryKey: ['my-submissions'] }),
        queryClient.invalidateQueries({ queryKey: ['testing-queue'] }),
        queryClient.invalidateQueries({ queryKey: ['manager-submissions'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
      ]);
      setSubmittingBug(null);
      notify(`${updated.issueId} moved to ${updated.status}.`);
    },
    onError: (error) => notify(getApiErrorMessage(error), 'error'),
  });

  const bugs = bugsQuery.data?.data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Developer Bug Fixes"
        title="My Issues"
        description="Manage assigned bugs and submit fixes for retesting."
        action={
          <select
            aria-label="Filter bugs by status"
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

      {bugsQuery.isLoading ? (
        <Spinner label="Loading assigned bugs..." />
      ) : bugsQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(bugsQuery.error)}
          onRetry={() => bugsQuery.refetch()}
        />
      ) : bugs.length === 0 ? (
        <EmptyState
          title="No bugs assigned to you"
          description="Only bugs assigned to you by a manager appear here."
        />
      ) : (
        <div className="space-y-3">
          {bugs.map((bug) => {
            const canStartFixing = bug.status === 'Assigned' || bug.status === 'Reopened';
            const canSubmitFix = bug.status === 'In Progress';
            const hasFeedback = Boolean(bug.testingFeedback);

            return (
              <div key={bug._id} className="rounded-xl border border-line bg-white p-4 shadow-sm">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        className="font-mono text-xs font-semibold text-blue-600 hover:underline"
                        to={`/issues/${bug._id}`}
                      >
                        {bug.issueId}
                      </Link>
                      <span className="rounded bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                        {bug.severity || 'Major'} Severity
                      </span>
                      <StatusBadge status={bug.status} />
                      <PriorityLabel priority={bug.priority} />
                    </div>

                    <div>
                      <Link
                        className="text-base font-semibold text-slate-900 hover:text-blue-700"
                        to={`/issues/${bug._id}`}
                      >
                        {bug.title}
                      </Link>
                    </div>

                    <div className="grid gap-2 text-xs sm:grid-cols-3">
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                        <p className="font-semibold text-slate-700">Steps to Reproduce</p>
                        <p className="mt-1 whitespace-pre-wrap text-slate-600">
                          {bug.reproductionSteps || '—'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                        <p className="font-semibold text-slate-700">Expected Result</p>
                        <p className="mt-1 whitespace-pre-wrap text-slate-600">
                          {bug.expectedBehavior || '—'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                        <p className="font-semibold text-slate-700">Actual Result</p>
                        <p className="mt-1 whitespace-pre-wrap text-slate-600">
                          {bug.actualBehavior || '—'}
                        </p>
                      </div>
                    </div>

                    {bug.testingFeedback && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        <span className="font-semibold">Tester Feedback: </span>
                        {bug.testingFeedback}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                      <span>
                        Project:{' '}
                        <strong className="font-medium text-slate-800">
                          {bug.project?.name || '—'}
                        </strong>
                      </span>
                      <span>
                        Reported By:{' '}
                        <strong className="font-medium text-slate-800">
                          {bug.reportedBy?.name || 'Unknown'}
                        </strong>
                      </span>
                      <span>
                        Deadline:{' '}
                        <strong className="font-medium text-slate-800">
                          {formatDate(bug.deadline)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {canStartFixing && (
                      <Button
                        size="sm"
                        loading={statusMutation.isPending}
                        onClick={() =>
                          statusMutation.mutate({
                            id: bug._id,
                            status: 'In Progress',
                          })
                        }
                      >
                        <Play size={14} /> Start Fixing
                      </Button>
                    )}

                    {canSubmitFix && (
                      <Button size="sm" onClick={() => setSubmittingBug(bug)}>
                        <Send size={14} /> Submit Fix for Retesting
                      </Button>
                    )}

                    <Link
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      to={`/issues/${bug._id}`}
                    >
                      <ExternalLink size={13} /> View Bug Details
                    </Link>

                    {hasFeedback && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setViewingFeedback(bug)}
                      >
                        <MessageSquareWarning size={14} /> View Tester Feedback
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {submittingBug && (
        <ResolutionNoteDialog
          mode="resolution"
          initialValue={submittingBug.resolutionNotes || ''}
          projectTestingUrl={submittingBug.project?.testingAppUrl || ''}
          initialPrUrl={submittingBug.prUrl || ''}
          submitting={statusMutation.isPending}
          onCancel={() => setSubmittingBug(null)}
          onSubmit={(payload) =>
            statusMutation.mutate({
              id: submittingBug._id,
              status: 'Ready for Testing',
              extra: payload,
            })
          }
        />
      )}

      {viewingFeedback && (
        <Modal
          onClose={() => setViewingFeedback(null)}
          title={`${viewingFeedback.issueId} — Tester Feedback`}
        >
          <div className="space-y-3 text-sm">
            <p className="whitespace-pre-wrap rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {viewingFeedback.testingFeedback}
            </p>
            <div className="flex justify-end gap-2">
              <Link
                className="inline-flex items-center rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                to={`/issues/${viewingFeedback._id}`}
              >
                Open Bug Details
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
