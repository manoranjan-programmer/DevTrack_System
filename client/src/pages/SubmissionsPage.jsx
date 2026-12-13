import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Eye } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, ErrorState, Modal, PageHeader, Spinner } from '../components/common/Primitives.jsx';
import { StatusBadge } from '../components/issues/IssueTable.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { getApiErrorMessage } from '../services/api.js';
import { getManagerSubmissions } from '../services/issueService.js';

const filterStatuses = ['', 'Ready for Testing', 'Testing', 'Verified', 'Reopened', 'Closed'];

export default function SubmissionsPage() {
  const { selectedProjectId } = useWorkspace();
  const [status, setStatus] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);

  const query = useQuery({
    queryKey: ['manager-submissions', 'page', selectedProjectId, status],
    queryFn: () =>
      getManagerSubmissions({
        ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
        ...(status ? { status } : {}),
        limit: 30,
      }),
  });

  const items = query.data?.data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Manager Review"
        title="Development Submissions"
        description="Monitor developer submissions, testing instructions, and QA results across your projects."
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {filterStatuses.map((opt) => (
          <button
            key={opt || 'all'}
            type="button"
            onClick={() => setStatus(opt)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              status === opt
                ? 'bg-brand text-white'
                : 'border border-line bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {opt || 'All'}
          </button>
        ))}
      </div>

      {query.isLoading ? (
        <Spinner label="Loading development submissions" />
      ) : query.isError ? (
        <ErrorState
          message={getApiErrorMessage(query.error, 'Could not load development submissions.')}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No development submissions found"
          description="When developers submit completed work for QA testing, their submissions appear here."
        />
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const dev = item.assignedDeveloper || item.assignedTo;
            const latest = item.submissions?.[0];
            const appUrl = item.testingAppUrl || item.project?.testingUrl;
            const tc = item.testCaseSummary || { total: 0, passed: 0, failed: 0 };

            return (
              <article key={item._id} className="rounded-xl border border-line bg-white p-5">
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
                      className="mt-1.5 block text-base font-semibold text-ink hover:text-brand"
                    >
                      {item.title}
                    </Link>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="secondary" onClick={() => setSelectedItem(item)}>
                      <Eye size={14} /> View Details
                    </Button>
                    <Link
                      to={`/issues/${item._id}`}
                      className="rounded-lg border border-line px-3 py-2 text-xs font-medium text-brand hover:bg-blue-50"
                    >
                      Open Issue
                    </Link>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-muted">Developer</span>
                    <p className="mt-1 font-medium text-ink">{dev?.name || 'Unassigned'}</p>
                  </div>
                  <div>
                    <span className="text-muted">Assigned Tester</span>
                    <p className="mt-1 font-medium text-ink">
                      {item.assignedTester?.name || 'Unassigned'}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted">Testing Results</span>
                    <p className="mt-1 font-medium text-purple-700">
                      {tc.passed}/{tc.total} passed
                      {tc.failed > 0 ? ` (${tc.failed} failed)` : ''}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted">Submitted At</span>
                    <p className="mt-1 font-medium text-ink">
                      {item.submittedForTestingAt
                        ? new Date(item.submittedForTestingAt).toLocaleString()
                        : '—'}
                    </p>
                  </div>
                </div>

                <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                  <p className="rounded-lg bg-slate-50 p-3 text-slate-700">
                    <strong>Implementation summary:</strong>{' '}
                    {latest?.implementationSummary || item.resolutionNotes}
                  </p>
                  <p className="rounded-lg bg-slate-50 p-3 text-slate-700">
                    <strong>Testing instructions:</strong>{' '}
                    {latest?.testingInstructions || item.testingInstructions || '—'}
                  </p>
                </div>

                {(appUrl || latest?.prUrl || item.prUrl) && (
                  <div className="mt-3 flex flex-wrap gap-4 text-xs">
                    {appUrl && (
                      <a
                        href={appUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
                      >
                        Application Testing URL <ExternalLink size={12} />
                      </a>
                    )}
                    {(latest?.prUrl || item.prUrl) && (
                      <a
                        href={latest?.prUrl || item.prUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-slate-700 hover:underline"
                      >
                        GitHub Commit / PR <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {selectedItem && (
        <Modal
          title={`Submission History · ${selectedItem.issueId}`}
          onClose={() => setSelectedItem(null)}
        >
          <div className="space-y-4 text-sm">
            <p className="font-semibold text-ink">{selectedItem.title}</p>
            {(selectedItem.submissions ?? []).map((sub) => (
              <div key={sub._id} className="rounded-lg border border-line bg-slate-50 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink">
                    Attempt #{sub.attemptNumber} · {sub.submittedBy?.name || 'Developer'}
                  </span>
                  <span className="text-muted">
                    {new Date(sub.submittedAt).toLocaleString()}
                  </span>
                </div>
                <p className="mt-2 text-slate-700">
                  <strong>Summary:</strong> {sub.implementationSummary}
                </p>
                <p className="mt-1 text-slate-600">
                  <strong>Testing instructions:</strong> {sub.testingInstructions}
                </p>
              </div>
            ))}
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setSelectedItem(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
