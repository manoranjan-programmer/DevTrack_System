import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, PageHeader, Spinner } from '../components/common/Primitives.jsx';
import { StatusBadge } from '../components/issues/IssueTable.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { getApiErrorMessage } from '../services/api.js';
import { getMySubmissions } from '../services/issueService.js';

export default function MySubmissionsPage() {
  const { selectedProjectId } = useWorkspace();

  const query = useQuery({
    queryKey: ['my-submissions', selectedProjectId],
    queryFn: () =>
      getMySubmissions({
        ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
        limit: 30,
      }),
  });

  const submissions = query.data?.data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Developer Workspace"
        title="My Submissions"
        description="Track your submitted development work, current QA status, and tester feedback."
      />

      {query.isLoading ? (
        <Spinner label="Loading your submissions" />
      ) : query.isError ? (
        <ErrorState
          message={getApiErrorMessage(query.error, 'Could not load your submissions.')}
        />
      ) : submissions.length === 0 ? (
        <EmptyState
          title="No submissions yet"
          description="Submit an in-progress task or bug fix from My Tasks to see your submission history here."
        />
      ) : (
        <div className="space-y-4">
          {submissions.map((sub) => {
            const appUrl = sub.testingAppUrl || sub.project?.testingUrl;
            return (
              <article key={sub._id} className="rounded-xl border border-line bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {sub.issue ? (
                        <Link
                          to={`/issues/${sub.issue._id}`}
                          className="font-mono text-xs font-semibold text-brand hover:underline"
                        >
                          {sub.issue.issueId}
                        </Link>
                      ) : null}
                      {sub.issue?.status && <StatusBadge status={sub.issue.status} />}
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        Attempt #{sub.attemptNumber}
                      </span>
                      <span className="text-xs text-muted">{sub.project?.name}</span>
                    </div>
                    {sub.issue && (
                      <Link
                        to={`/issues/${sub.issue._id}`}
                        className="mt-1.5 block text-base font-semibold text-ink hover:text-brand"
                      >
                        {sub.issue.title}
                      </Link>
                    )}
                  </div>
                  <time className="text-xs text-muted">
                    {new Date(sub.submittedAt).toLocaleString()}
                  </time>
                </div>

                <div className="mt-3 grid gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2">
                  <p className="rounded-lg bg-slate-50 p-3 text-slate-700">
                    <strong>Implementation summary:</strong> {sub.implementationSummary}
                  </p>
                  <p className="rounded-lg bg-slate-50 p-3 text-slate-700">
                    <strong>Testing instructions:</strong> {sub.testingInstructions}
                  </p>
                </div>

                {sub.issue?.testingFeedback && (
                  <p className="mt-3 rounded-lg bg-purple-50 px-3 py-2 text-xs text-purple-900">
                    <strong>Tester feedback:</strong> {sub.issue.testingFeedback}
                  </p>
                )}

                {(appUrl || sub.prUrl) && (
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
                    {sub.prUrl && (
                      <a
                        href={sub.prUrl}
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
    </>
  );
}
