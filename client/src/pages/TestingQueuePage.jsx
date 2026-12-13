import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, ExternalLink, Eye, Play, ShieldCheck, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, ErrorState, Modal, PageHeader, Spinner } from '../components/common/Primitives.jsx';
import { useToast } from '../components/common/Toast.jsx';
import { PriorityLabel, StatusBadge } from '../components/issues/IssueTable.jsx';
import ResolutionNoteDialog from '../components/issues/ResolutionNoteDialog.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { getApiErrorMessage } from '../services/api.js';
import { getTestingQueue, updateIssueStatus } from '../services/issueService.js';
import { formatDate, initials } from '../utils/format.js';

const tabs = [
  ['all', 'All Assigned Tests'],
  ['ready', 'Ready for Testing'],
  ['testing', 'Testing'],
  ['verified', 'Verified'],
  ['reopened', 'Failed or Reopened'],
];

export default function TestingQueuePage() {
  const [tab, setTab] = useState('all');
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState(1);
  const [viewingSubmission, setViewingSubmission] = useState(null);
  const [rejectingIssue, setRejectingIssue] = useState(null);
  const { selectedProjectId } = useWorkspace();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const queueQuery = useQuery({
    queryKey: ['testing-queue', { tab, category, projectId: selectedProjectId, page }],
    queryFn: () =>
      getTestingQueue({
        tab,
        ...(category !== 'all' ? { category } : {}),
        ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
        page,
        limit: 20,
      }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ issueId, status, testingFeedback }) =>
      updateIssueStatus(issueId, status, { testingFeedback }),
    onSuccess: async (updated) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['testing-queue'] }),
        queryClient.invalidateQueries({ queryKey: ['issues'] }),
        queryClient.invalidateQueries({ queryKey: ['approvals'] }),
        queryClient.invalidateQueries({ queryKey: ['manager-submissions'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ]);
      setRejectingIssue(null);
      notify(`${updated.issueId} moved to ${updated.status}.`);
    },
    onError: (error) => notify(getApiErrorMessage(error), 'error'),
  });

  const issues = queueQuery.data?.data ?? [];
  const pagination = queueQuery.data?.pagination;

  return (
    <>
      <PageHeader
        eyebrow="Quality Assurance"
        title="Testing Queue"
        description="Review fixes assigned to you, execute test cases, and verify or reject submissions."
        action={
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            {[
              ['all', 'All Work'],
              ['tasks', 'Development Testing'],
              ['bugs', 'Bug Retesting'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setCategory(key);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  category === key
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setPage(1);
            }}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
              tab === key
                ? 'bg-purple-700 text-white'
                : 'border border-line bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {queueQuery.isLoading ? (
        <Spinner label="Loading testing queue" />
      ) : queueQuery.isError ? (
        <ErrorState message={getApiErrorMessage(queueQuery.error, 'Could not load testing queue.')} />
      ) : issues.length === 0 ? (
        <EmptyState
          title="No assigned testing tasks"
          description="Issues assigned to you for QA verification will appear here."
        />
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {issues.map((issue) => {
              const dev = issue.assignedDeveloper || issue.assignedTo;
              const summary = issue.testCaseSummary || { total: 0, passed: 0, failed: 0 };
              return (
                <div key={issue._id} className="rounded-xl border border-line bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-brand">{issue.issueId}</span>
                    <StatusBadge status={issue.status} />
                  </div>
                  <Link to={`/issues/${issue._id}`} className="mt-2 block text-sm font-medium text-ink hover:text-brand">
                    {issue.title}
                  </Link>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted">
                    <PriorityLabel priority={issue.priority} />
                    <span>Attempt #{issue.testAttempt || 1}</span>
                    <span className="text-purple-700">
                      {summary.passed}/{summary.total} passed
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                    <span className="text-slate-600">{dev ? `Dev: ${dev.name}` : 'Unassigned'}</span>
                    <Link
                      to={`/issues/${issue._id}`}
                      className="rounded-lg border border-line px-3 py-1 font-medium text-brand hover:bg-blue-50"
                    >
                      Open & Test
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="hidden overflow-hidden rounded-xl border border-line bg-white md:block">
            <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Issue</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Developer</th>
                  <th className="px-4 py-3">Test Progress</th>
                  <th className="px-4 py-3">Deadline</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {issues.map((issue) => {
                  const dev = issue.assignedDeveloper || issue.assignedTo;
                  const summary = issue.testCaseSummary || { total: 0, passed: 0, failed: 0 };
                  return (
                    <tr key={issue._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <Link to={`/issues/${issue._id}`} className="block">
                          <span className="font-mono text-xs font-semibold text-brand">
                            {issue.issueId}
                          </span>
                          <span className="mt-1 block max-w-sm truncate font-medium text-ink hover:text-brand">
                            {issue.title}
                          </span>
                          <span className="mt-0.5 block text-xs text-muted">
                            {issue.project?.key} · Attempt #{issue.testAttempt || 1}
                          </span>
                        </Link>
                      </td>
                      <td className="px-4 py-4">
                        <StatusBadge status={issue.status} />
                      </td>
                      <td className="px-4 py-4">
                        <PriorityLabel priority={issue.priority} />
                      </td>
                      <td className="px-4 py-4">
                        {dev ? (
                          <span className="inline-flex items-center gap-2 text-xs text-slate-600">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-green-100 text-[10px] font-semibold text-green-800">
                              {initials(dev.name)}
                            </span>
                            {dev.name}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-700">
                        <span className="inline-flex items-center gap-1.5">
                          <ClipboardList size={14} className="text-purple-700" />
                          {summary.passed}/{summary.total} passed
                          {summary.failed > 0 ? ` (${summary.failed} failed)` : ''}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-4 text-xs ${issue.isOverdue ? 'font-medium text-red-600' : 'text-slate-500'}`}
                      >
                        {formatDate(issue.deadline)}
                      </td>
                      <td className="px-4 py-4 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          <Button
                            variant="secondary"
                            onClick={() => setViewingSubmission(issue)}
                          >
                            <Eye size={13} /> View Submission
                          </Button>
                          {(issue.testingAppUrl || issue.project?.testingUrl) && (
                            <a
                              href={issue.testingAppUrl || issue.project?.testingUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Open App <ExternalLink size={12} />
                            </a>
                          )}
                          {issue.status === 'Ready for Testing' && (
                            <Button
                              variant="secondary"
                              disabled={statusMutation.isPending}
                              onClick={() =>
                                statusMutation.mutate({ issueId: issue._id, status: 'Testing' })
                              }
                            >
                              <Play size={13} /> Start Testing
                            </Button>
                          )}
                          {issue.status === 'Testing' && (
                            <>
                              <Button
                                disabled={statusMutation.isPending}
                                onClick={() =>
                                  statusMutation.mutate({ issueId: issue._id, status: 'Verified' })
                                }
                              >
                                <ShieldCheck size={13} /> Verify Fix
                              </Button>
                              <Button
                                variant="danger"
                                disabled={statusMutation.isPending}
                                onClick={() => setRejectingIssue(issue)}
                              >
                                <XCircle size={13} /> Reject Fix
                              </Button>
                            </>
                          )}
                          <Link
                            to={`/issues/${issue._id}`}
                            className="inline-flex rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-brand hover:bg-blue-50"
                          >
                            Open & Test
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pagination && pagination.pages > 1 && (
            <div className="flex items-center justify-between border-t border-line px-5 py-3 text-xs text-muted">
              <span>{pagination.total} assigned tasks</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded border border-line px-2.5 py-1 disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded border border-line px-2.5 py-1 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
        </>
      )}

      {viewingSubmission && (
        <Modal
          title={`Submission · ${viewingSubmission.issueId}`}
          onClose={() => setViewingSubmission(null)}
        >
          <div className="space-y-4 text-sm">
            <div>
              <p className="font-semibold text-ink">{viewingSubmission.title}</p>
              <p className="mt-1 text-xs text-muted">
                Attempt #{viewingSubmission.testAttempt || 1} · Submitted{' '}
                {viewingSubmission.submittedForTestingAt
                  ? new Date(viewingSubmission.submittedForTestingAt).toLocaleString()
                  : '—'}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 text-xs">
              <p className="font-semibold text-slate-700">Implementation summary / resolution notes</p>
              <p className="mt-1 whitespace-pre-wrap text-slate-600">
                {viewingSubmission.resolutionNotes || viewingSubmission.implementationNotes || 'No summary provided.'}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 text-xs">
              <p className="font-semibold text-slate-700">Testing instructions</p>
              <p className="mt-1 whitespace-pre-wrap text-slate-600">
                {viewingSubmission.testingInstructions || 'No instructions provided.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs">
              {(viewingSubmission.testingAppUrl || viewingSubmission.project?.testingUrl) && (
                <a
                  href={viewingSubmission.testingAppUrl || viewingSubmission.project?.testingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
                >
                  Open Application URL <ExternalLink size={12} />
                </a>
              )}
              {viewingSubmission.prUrl && (
                <a
                  href={viewingSubmission.prUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-slate-700 hover:underline"
                >
                  GitHub Commit / PR <ExternalLink size={12} />
                </a>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setViewingSubmission(null)}>
                Close
              </Button>
              <Link
                to={`/issues/${viewingSubmission._id}`}
                className="inline-flex items-center rounded-lg bg-brand px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                Open Issue & Test Cases
              </Link>
            </div>
          </div>
        </Modal>
      )}

      {rejectingIssue && (
        <ResolutionNoteDialog
          mode="feedback"
          submitting={statusMutation.isPending}
          onCancel={() => setRejectingIssue(null)}
          onSubmit={(values) =>
            statusMutation.mutate({
              issueId: rejectingIssue._id,
              status: 'Reopened',
              ...values,
            })
          }
        />
      )}
    </>
  );
}
