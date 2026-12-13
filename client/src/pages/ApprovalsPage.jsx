import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, RotateCcw, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, ErrorState, PageHeader, Spinner } from '../components/common/Primitives.jsx';
import { useToast } from '../components/common/Toast.jsx';
import { PriorityLabel, StatusBadge } from '../components/issues/IssueTable.jsx';
import ResolutionNoteDialog from '../components/issues/ResolutionNoteDialog.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { getApiErrorMessage } from '../services/api.js';
import { getManagerApprovals, updateIssueStatus } from '../services/issueService.js';

export default function ApprovalsPage() {
  const { selectedProjectId } = useWorkspace();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [reopeningIssue, setReopeningIssue] = useState(null);

  const approvalsQuery = useQuery({
    queryKey: ['approvals', { projectId: selectedProjectId }],
    queryFn: () =>
      getManagerApprovals({
        ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
        limit: 50,
      }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ issueId, status, testingFeedback }) =>
      updateIssueStatus(issueId, status, { testingFeedback }),
    onSuccess: async (updated) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['approvals'] }),
        queryClient.invalidateQueries({ queryKey: ['issues'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
      ]);
      setReopeningIssue(null);
      notify(`${updated.issueId} moved to ${updated.status}.`);
    },
    onError: (error) => notify(getApiErrorMessage(error), 'error'),
  });

  const issues = approvalsQuery.data?.data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Manager Review"
        title="Approvals"
        description="Review verified development tasks and bug fixes before final closure."
      />

      {approvalsQuery.isLoading ? (
        <Spinner label="Loading verified issues" />
      ) : approvalsQuery.isError ? (
        <ErrorState message={getApiErrorMessage(approvalsQuery.error, 'Could not load approvals.')} />
      ) : issues.length === 0 ? (
        <EmptyState
          title="No verified issues awaiting closure"
          description="Issues verified by your assigned testers will appear here for final manager closure."
        />
      ) : (
        <div className="space-y-4">
          {issues.map((issue) => {
            const dev = issue.assignedDeveloper || issue.assignedTo;
            const summary = issue.testCaseSummary || { total: 0, passed: 0 };
            const testsComplete = summary.total > 0 && summary.passed === summary.total;

            return (
              <article key={issue._id} className="rounded-xl border border-line bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/issues/${issue._id}`}
                        className="font-mono text-xs font-semibold text-brand hover:underline"
                      >
                        {issue.issueId}
                      </Link>
                      <StatusBadge status={issue.status} />
                      <PriorityLabel priority={issue.priority} />
                      <span className="text-xs text-muted">{issue.project?.name}</span>
                    </div>
                    <Link
                      to={`/issues/${issue._id}`}
                      className="mt-2 block text-base font-semibold text-ink hover:text-brand"
                    >
                      {issue.title}
                    </Link>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      disabled={statusMutation.isPending}
                      onClick={() => setReopeningIssue(issue)}
                    >
                      <RotateCcw size={15} /> Reopen
                    </Button>
                    <Button
                      disabled={statusMutation.isPending || !testsComplete}
                      onClick={() =>
                        statusMutation.mutate({ issueId: issue._id, status: 'Closed' })
                      }
                    >
                      <ShieldCheck size={15} /> Approve & Close
                    </Button>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-muted">Developer</span>
                    <p className="mt-1 font-medium text-ink">{dev?.name || 'Unassigned'}</p>
                  </div>
                  <div>
                    <span className="text-muted">Tester</span>
                    <p className="mt-1 font-medium text-ink">
                      {issue.assignedTester?.name || 'Unassigned'}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted">Test Case Results</span>
                    <p className="mt-1 flex items-center gap-1 font-medium text-green-700">
                      <CheckCircle2 size={13} /> {summary.passed}/{summary.total} passed
                    </p>
                  </div>
                  <div>
                    <span className="text-muted">Verified At</span>
                    <p className="mt-1 font-medium text-ink">
                      {issue.verifiedAt ? new Date(issue.verifiedAt).toLocaleString() : '—'}
                    </p>
                  </div>
                </div>

                {issue.resolutionNotes && (
                  <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <strong>Resolution notes:</strong> {issue.resolutionNotes}
                  </p>
                )}
                {issue.testingFeedback && (
                  <p className="mt-2 rounded-lg bg-purple-50 px-3 py-2 text-xs text-purple-900">
                    <strong>Testing feedback:</strong> {issue.testingFeedback}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {reopeningIssue && (
        <ResolutionNoteDialog
          mode="reopen"
          submitting={statusMutation.isPending}
          onCancel={() => setReopeningIssue(null)}
          onSubmit={(values) =>
            statusMutation.mutate({
              issueId: reopeningIssue._id,
              status: 'Reopened',
              ...values,
            })
          }
        />
      )}
    </>
  );
}
