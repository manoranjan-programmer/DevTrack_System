import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, PageHeader, Spinner } from '../components/common/Primitives.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { getApiErrorMessage } from '../services/api.js';
import { getTestHistory } from '../services/testCaseService.js';

export default function TestHistoryPage() {
  const { selectedProjectId } = useWorkspace();

  const query = useQuery({
    queryKey: ['test-history', { projectId: selectedProjectId }],
    queryFn: () =>
      getTestHistory({
        ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
        limit: 50,
      }),
  });

  const executions = query.data?.data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Quality Assurance"
        title="Test History"
        description="Audit log of executed test cases across your projects and fix attempts."
      />

      {query.isLoading ? (
        <Spinner label="Loading test history" />
      ) : query.isError ? (
        <ErrorState message={getApiErrorMessage(query.error, 'Could not load test history.')} />
      ) : executions.length === 0 ? (
        <EmptyState
          title="No test executions yet"
          description="Executed test case results will appear here."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Test Case</th>
                  <th className="px-4 py-3">Issue</th>
                  <th className="px-4 py-3">Attempt</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3">Actual Result</th>
                  <th className="px-4 py-3">Tester</th>
                  <th className="px-4 py-3">Executed At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {executions.map((exec) => (
                  <tr key={exec._id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <span className="font-mono text-xs font-semibold text-purple-700">
                        {exec.testCaseId}
                      </span>
                      <p className="mt-1 text-xs text-ink">{exec.testCaseTitle}</p>
                    </td>
                    <td className="px-4 py-4">
                      {exec.issue ? (
                        <Link
                          to={`/issues/${exec.issue._id}`}
                          className="text-xs font-medium text-brand hover:underline"
                        >
                          {exec.issue.issueId}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">#{exec.testAttempt}</td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          exec.status === 'Passed'
                            ? 'bg-green-50 text-green-700'
                            : exec.status === 'Failed'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {exec.status === 'Passed' ? (
                          <CheckCircle2 size={12} />
                        ) : (
                          <XCircle size={12} />
                        )}
                        {exec.status}
                      </span>
                    </td>
                    <td className="max-w-xs truncate px-4 py-4 text-xs text-slate-600">
                      {exec.actualResult}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      {exec.executedBy?.name || 'Tester'}
                    </td>
                    <td className="px-4 py-4 text-xs text-muted">
                      {new Date(exec.executedAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
