import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck, History, Play, Plus, Trash2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { getApiErrorMessage } from '../../services/api.js';
import {
  createTestCase,
  deleteTestCase,
  executeTestCase,
} from '../../services/testCaseService.js';
import { Button, Modal } from '../common/Primitives.jsx';
import { useToast } from '../common/Toast.jsx';

const testCaseSchema = z.object({
  title: z.string().trim().min(1, 'Enter a test case title').max(160),
  description: z.string().trim().max(5000).optional(),
  testScenario: z.string().trim().max(3000).optional(),
  preconditions: z.string().trim().max(3000).optional(),
  testSteps: z.string().trim().min(1, 'Enter test steps').max(10000),
  testInput: z.string().trim().max(3000).optional(),
  expectedResult: z.string().trim().min(1, 'Enter expected result').max(5000),
});

const executeSchema = z.object({
  status: z.enum(['Passed', 'Failed', 'Blocked']),
  actualResult: z.string().trim().min(1, 'Record the actual result').max(5000),
  remarks: z.string().trim().max(3000).optional(),
});

const tcStatusBadge = {
  'Not Executed': 'bg-slate-100 text-slate-600',
  Passed: 'bg-green-50 text-green-700',
  Failed: 'bg-red-50 text-red-700',
  Blocked: 'bg-amber-50 text-amber-700',
};

function CreateTestCaseModal({ onSubmit, onCancel, submitting }) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(testCaseSchema),
    defaultValues: {
      title: '',
      description: '',
      testScenario: '',
      preconditions: '',
      testSteps: '',
      testInput: '',
      expectedResult: '',
    },
  });

  return (
    <Modal title="Add test case" onClose={onCancel}>
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Title</span>
          <input className="field-control" placeholder="e.g. Verify valid login redirects to dashboard" {...register('title')} />
          {errors.title && <span className="field-error">{errors.title.message}</span>}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Test scenario (optional)</span>
          <input className="field-control" placeholder="e.g. Valid user authentication flow" {...register('testScenario')} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Preconditions (optional)</span>
          <input className="field-control" placeholder="e.g. Registered developer account exists" {...register('preconditions')} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Test steps</span>
          <textarea className="field-control min-h-20 resize-y" placeholder="1. Open /login&#10;2. Enter credentials&#10;3. Click Sign in" {...register('testSteps')} />
          {errors.testSteps && <span className="field-error">{errors.testSteps.message}</span>}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Test input (optional)</span>
          <input className="field-control" placeholder="e.g. email=qa@example.com" {...register('testInput')} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Expected result</span>
          <textarea className="field-control min-h-16 resize-y" placeholder="User is navigated to /dashboard with HTTP 200" {...register('expectedResult')} />
          {errors.expectedResult && <span className="field-error">{errors.expectedResult.message}</span>}
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Creating…' : 'Create test case'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ExecuteTestCaseModal({ testCase, onSubmit, onCancel, submitting }) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(executeSchema),
    defaultValues: {
      status: 'Passed',
      actualResult: testCase.actualResult || '',
      remarks: testCase.remarks || '',
    },
  });

  return (
    <Modal title={`Execute ${testCase.testCaseId}`} onClose={onCancel}>
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          <p className="font-semibold text-ink">{testCase.title}</p>
          <p className="mt-1">
            <strong>Expected:</strong> {testCase.expectedResult}
          </p>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Result</span>
          <select className="field-control" {...register('status')}>
            <option value="Passed">Passed</option>
            <option value="Failed">Failed</option>
            <option value="Blocked">Blocked</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Actual result</span>
          <textarea className="field-control min-h-20 resize-y" placeholder="Describe what you observed during execution" {...register('actualResult')} />
          {errors.actualResult && <span className="field-error">{errors.actualResult.message}</span>}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Remarks (optional)</span>
          <input className="field-control" placeholder="Environment, browser, or extra notes" {...register('remarks')} />
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : 'Save test result'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function TestCasesSection({
  issue,
  testCases = [],
  testExecutions = [],
  role,
  userId,
  onRefresh,
}) {
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [executingCase, setExecutingCase] = useState(null);

  const testerId = issue.assignedTester?.id || issue.assignedTester?._id || issue.assignedTester;
  const isAssignedTester = role === 'tester' && testerId && String(testerId) === String(userId);
  const canCreate = role === 'manager' || isAssignedTester;
  const canExecute = isAssignedTester && issue.status === 'Testing';

  const invalidateAll = async () => {
    await Promise.all([
      onRefresh(),
      queryClient.invalidateQueries({ queryKey: ['my-test-cases'] }),
      queryClient.invalidateQueries({ queryKey: ['test-history'] }),
      queryClient.invalidateQueries({ queryKey: ['testing-queue'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (values) => createTestCase(issue._id, values),
    onSuccess: async () => {
      await invalidateAll();
      setCreating(false);
      notify('Test case added.');
    },
    onError: (error) => notify(getApiErrorMessage(error), 'error'),
  });

  const executeMutation = useMutation({
    mutationFn: ({ testCaseId, values }) => executeTestCase(testCaseId, values),
    onSuccess: async (result) => {
      await invalidateAll();
      setExecutingCase(null);
      notify(`${result.testCase.testCaseId} marked as ${result.testCase.status}.`);
    },
    onError: (error) => notify(getApiErrorMessage(error), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (testCaseId) => deleteTestCase(testCaseId),
    onSuccess: async () => {
      await invalidateAll();
      notify('Test case deleted.');
    },
    onError: (error) => notify(getApiErrorMessage(error), 'error'),
  });

  const summary = issue.testCaseSummary || {
    total: testCases.length,
    passed: 0,
    failed: 0,
    blocked: 0,
    notExecuted: testCases.length,
  };

  return (
    <section className="rounded-xl border border-line bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <ClipboardCheck size={18} className="text-purple-700" />
            Test cases
          </h2>
          <p className="mt-1 text-xs text-muted">
            Attempt #{issue.testAttempt || 1} · {summary.passed}/{summary.total} passed
            {summary.failed > 0 ? ` · ${summary.failed} failed` : ''}
            {summary.blocked > 0 ? ` · ${summary.blocked} blocked` : ''}
          </p>
        </div>
        {canCreate && (
          <Button variant="secondary" onClick={() => setCreating(true)}>
            <Plus size={15} /> Create Test Case
          </Button>
        )}
      </div>

      {testCases.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-line p-4 text-sm text-muted">
          No test cases created yet. {canCreate ? 'Add at least one test case to verify this fix.' : ''}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {testCases.map((tc) => (
            <li key={tc._id} className="rounded-lg border border-line p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-purple-700">
                      {tc.testCaseId}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${tcStatusBadge[tc.status] || 'bg-slate-100 text-slate-600'}`}
                    >
                      {tc.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-ink">{tc.title}</p>
                </div>
                <div className="flex items-center gap-2">
                  {canExecute && (
                    <Button variant="secondary" onClick={() => setExecutingCase(tc)}>
                      <Play size={14} /> Record Test Result
                    </Button>
                  )}
                  {role === 'tester' && tc.status === 'Failed' && (
                    <Link
                      to={`/report-bug?projectId=${issue.project?.id || issue.project?._id}&relatedTask=${issue._id}&testCaseId=${encodeURIComponent(tc.testCaseId)}&expected=${encodeURIComponent(tc.expectedResult || '')}&actual=${encodeURIComponent(tc.actualResult || '')}`}
                      className="inline-flex items-center rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                    >
                      Report Bug
                    </Link>
                  )}
                  {canCreate && (
                    <button
                      type="button"
                      aria-label={`Delete ${tc.testCaseId}`}
                      onClick={() => deleteMutation.mutate(tc._id)}
                      className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
                {tc.testScenario && (
                  <div className="sm:col-span-2">
                    <span className="font-semibold text-slate-700">Scenario:</span> {tc.testScenario}
                  </div>
                )}
                <div>
                  <span className="font-semibold text-slate-700">Steps:</span>{' '}
                  <span className="whitespace-pre-wrap">{tc.testSteps}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700">Expected:</span>{' '}
                  <span className="whitespace-pre-wrap">{tc.expectedResult}</span>
                </div>
                {tc.testInput && (
                  <div className="sm:col-span-2">
                    <span className="font-semibold text-slate-700">Test input:</span> {tc.testInput}
                  </div>
                )}
              </div>
              {tc.actualResult && (
                <p className="mt-2 rounded bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  <strong>Actual result:</strong> {tc.actualResult}
                  {tc.remarks ? ` — ${tc.remarks}` : ''}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {testExecutions.length > 0 && (
        <div className="mt-6 border-t border-line pt-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <History size={16} className="text-slate-500" /> Testing history
          </h3>
          <ul className="mt-3 space-y-2">
            {testExecutions.slice(0, 8).map((exec) => (
              <li
                key={exec._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
              >
                <span className="flex items-center gap-2">
                  {exec.status === 'Passed' ? (
                    <CheckCircle2 size={14} className="text-green-600" />
                  ) : (
                    <XCircle size={14} className="text-red-600" />
                  )}
                  <span className="font-mono font-semibold">{exec.testCaseId}</span>
                  <span>Attempt #{exec.testAttempt}</span>
                  <span className="text-muted">by {exec.executedBy?.name || 'Tester'}</span>
                </span>
                <span className="text-muted">{new Date(exec.executedAt).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {creating && (
        <CreateTestCaseModal
          submitting={createMutation.isPending}
          onCancel={() => setCreating(false)}
          onSubmit={(values) => createMutation.mutate(values)}
        />
      )}
      {executingCase && (
        <ExecuteTestCaseModal
          testCase={executingCase}
          submitting={executeMutation.isPending}
          onCancel={() => setExecutingCase(null)}
          onSubmit={(values) =>
            executeMutation.mutate({ testCaseId: executingCase._id, values })
          }
        />
      )}
    </section>
  );
}
