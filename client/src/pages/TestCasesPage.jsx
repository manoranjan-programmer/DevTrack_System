import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, PageHeader, Spinner } from '../components/common/Primitives.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { getApiErrorMessage } from '../services/api.js';
import { getMyTestCases } from '../services/testCaseService.js';

const statusBadge = {
  'Not Executed': 'bg-slate-100 text-slate-600',
  Passed: 'bg-green-50 text-green-700',
  Failed: 'bg-red-50 text-red-700',
  Blocked: 'bg-amber-50 text-amber-700',
};

export default function TestCasesPage() {
  const [status, setStatus] = useState('');
  const { selectedProjectId } = useWorkspace();

  const query = useQuery({
    queryKey: ['my-test-cases', { projectId: selectedProjectId, status }],
    queryFn: () =>
      getMyTestCases({
        ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
        ...(status ? { status } : {}),
        limit: 50,
      }),
  });

  const testCases = query.data?.data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Quality Assurance"
        title="Test Cases"
        description="Browse test cases you created or are assigned to execute."
        action={
          <select
            aria-label="Filter by test status"
            className="filter-control"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            {['Not Executed', 'Passed', 'Failed', 'Blocked'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        }
      />

      {query.isLoading ? (
        <Spinner label="Loading test cases" />
      ) : query.isError ? (
        <ErrorState message={getApiErrorMessage(query.error, 'Could not load test cases.')} />
      ) : testCases.length === 0 ? (
        <EmptyState
          title="No test cases found"
          description="Open an issue in your Testing Queue to create and execute test cases."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Test Case</th>
                  <th className="px-4 py-3">Issue</th>
                  <th className="px-4 py-3">Attempt</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Executed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {testCases.map((tc) => (
                  <tr key={tc._id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <span className="font-mono text-xs font-semibold text-purple-700">
                        {tc.testCaseId}
                      </span>
                      <p className="mt-1 font-medium text-ink">{tc.title}</p>
                    </td>
                    <td className="px-4 py-4">
                      {tc.issue ? (
                        <Link
                          to={`/issues/${tc.issue._id}`}
                          className="text-xs font-medium text-brand hover:underline"
                        >
                          {tc.issue.issueId} · {tc.issue.title}
                        </Link>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">#{tc.testAttempt || 1}</td>
                    <td className="px-4 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${statusBadge[tc.status] || 'bg-slate-100 text-slate-600'}`}
                      >
                        {tc.status}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-xs text-muted">
                      {tc.executedAt ? new Date(tc.executedAt).toLocaleString() : 'Not executed'}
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
