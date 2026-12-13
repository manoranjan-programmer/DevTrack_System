import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Pencil,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, ErrorState, Modal, PageHeader, Spinner } from '../components/common/Primitives.jsx';
import { useToast } from '../components/common/Toast.jsx';
import IssueComments from '../components/issues/IssueComments.jsx';
import IssueForm from '../components/issues/IssueForm.jsx';
import { PriorityLabel, StatusBadge } from '../components/issues/IssueTable.jsx';
import ResolutionNoteDialog from '../components/issues/ResolutionNoteDialog.jsx';
import TestCasesSection from '../components/issues/TestCasesSection.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getApiErrorMessage } from '../services/api.js';
import {
  assignDeveloper,
  assignTester,
  deleteIssue,
  getIssue,
  updateIssue,
  updateIssueStatus,
} from '../services/issueService.js';
import { getProject, getProjectMembers } from '../services/projectService.js';
import { formatDate, getProjectRole, initials } from '../utils/format.js';
import { allowedStatusTransitions } from '../utils/lifecycle.js';

const actionLabels = {
  created: 'created this issue',
  developer_assigned: 'updated assigned developer',
  tester_assigned: 'updated assigned tester',
  assignment_changed: 'changed the assignee',
  role_changed: 'updated a member role',
  priority_changed: 'changed the priority',
  status_changed: 'changed the status',
  fix_submitted: 'submitted the fix for testing',
  test_executed: 'executed a test case',
  test_approved: 'verified the fix',
  test_rejected: 'rejected the fix and reopened',
  resolution_approved: 'approved the resolution',
  issue_reopened: 'reopened the issue',
  issue_closed: 'closed the issue',
};

function ActivityLabel({ activity }) {
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      <span className="relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line bg-white text-slate-500">
        {activity.action === 'issue_closed' || activity.action === 'test_approved' ? (
          <CheckCircle2 size={14} />
        ) : (
          <RotateCcw size={14} />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-slate-700">
          <span className="font-medium">{activity.performedBy?.name || 'A team member'}</span>{' '}
          {actionLabels[activity.action] || activity.action}
        </p>
        {(activity.previousValue || activity.newValue) && (
          <p className="mt-1 text-xs text-muted">
            {String(activity.previousValue ?? '—')} → {String(activity.newValue ?? '—')}
          </p>
        )}
        <time className="mt-1 block text-xs text-slate-400">
          {new Date(activity.createdAt).toLocaleString()}
        </time>
      </div>
    </li>
  );
}

export default function IssueDetailsPage() {
  const { issueId } = useParams();
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [editingNotes, setEditingNotes] = useState(false);
  const [implDraft, setImplDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [prDraft, setPrDraft] = useState('');
  const [pendingDialog, setPendingDialog] = useState(null);

  const issueQuery = useQuery({ queryKey: ['issue', issueId], queryFn: () => getIssue(issueId) });
  const projectId = issueQuery.data?.project?.id;
  const projectQuery = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => getProject(projectId),
    enabled: Boolean(projectId),
  });
  const membersQuery = useQuery({
    queryKey: ['project-members', projectId],
    queryFn: () => getProjectMembers(projectId),
    enabled: Boolean(projectId),
  });

  const project = projectQuery.data;
  const role = getProjectRole(project, user?.id);
  const manager = role === 'manager';

  async function refreshIssueData() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['issue', issueId] }),
      queryClient.invalidateQueries({ queryKey: ['issues'] }),
      queryClient.invalidateQueries({ queryKey: ['my-issues'] }),
      queryClient.invalidateQueries({ queryKey: ['testing-queue'] }),
      queryClient.invalidateQueries({ queryKey: ['approvals'] }),
      queryClient.invalidateQueries({ queryKey: ['manager-submissions'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      queryClient.invalidateQueries({ queryKey: ['project', projectId] }),
      queryClient.invalidateQueries({ queryKey: ['projects'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['project-analytics', projectId] }),
    ]);
  }

  const mutationOptions = {
    onError: (error) => notify(getApiErrorMessage(error), 'error'),
  };

  const editMutation = useMutation({
    mutationFn: (details) => updateIssue(issueId, details),
    onSuccess: async () => {
      await refreshIssueData();
      setEditing(false);
      setEditingNotes(false);
      notify('Issue updated.');
    },
    ...mutationOptions,
  });

  const devAssignMutation = useMutation({
    mutationFn: (assignedDeveloper) => assignDeveloper(issueId, assignedDeveloper),
    onSuccess: async () => {
      await refreshIssueData();
      notify('Assigned developer updated.');
    },
    ...mutationOptions,
  });

  const testerAssignMutation = useMutation({
    mutationFn: (assignedTester) => assignTester(issueId, assignedTester),
    onSuccess: async () => {
      await refreshIssueData();
      notify('Assigned tester updated.');
    },
    ...mutationOptions,
  });

  const statusMutation = useMutation({
    mutationFn: ({
      status,
      implementationNotes,
      resolutionNotes,
      testingInstructions,
      testingAppUrl,
      completionConfirmed,
      prUrl,
      testingFeedback,
    }) =>
      updateIssueStatus(issueId, status, {
        implementationNotes,
        resolutionNotes,
        testingInstructions,
        testingAppUrl,
        completionConfirmed,
        prUrl,
        testingFeedback,
      }),
    onSuccess: async (updated) => {
      await refreshIssueData();
      setPendingDialog(null);
      notify(`${updated.issueId} moved to ${updated.status}.`);
    },
    ...mutationOptions,
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteIssue(issueId),
    onSuccess: async () => {
      await refreshIssueData();
      notify('Issue deleted.');
      navigate('/issues', { replace: true });
    },
    ...mutationOptions,
  });

  if (issueQuery.isLoading) return <Spinner label="Loading issue" />;
  if (issueQuery.isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(issueQuery.error, 'Issue not found or access denied.')}
      />
    );
  }

  const issue = issueQuery.data;
  const developer = issue.assignedDeveloper || issue.assignedTo;
  const tester = issue.assignedTester;
  const transitions = allowedStatusTransitions(issue, role, user?.id);

  const members = membersQuery.data ?? [];
  const developers = members.filter((m) => m.role === 'developer');
  const testers = members.filter((m) => m.role === 'tester');

  const isAssignedDev =
    role === 'developer' && developer && String(developer.id || developer._id) === String(user?.id);
  const isAssignedTester =
    role === 'tester' && tester && String(tester.id || tester._id) === String(user?.id);

  function triggerTransition(targetStatus) {
    if (targetStatus === 'Ready for Testing') {
      setPendingDialog({ status: targetStatus, mode: 'resolution', initialValue: issue.resolutionNotes || '' });
      return;
    }
    if (targetStatus === 'Reopened') {
      setPendingDialog({
        status: targetStatus,
        mode: role === 'tester' ? 'feedback' : 'reopen',
        initialValue: '',
      });
      return;
    }
    statusMutation.mutate({ status: targetStatus });
  }

  return (
    <>
      <Link to="/issues" className="mb-5 inline-flex items-center gap-2 text-sm text-muted hover:text-brand">
        <ArrowLeft size={16} /> All issues
      </Link>
      <PageHeader
        eyebrow={`${issue.project?.key || 'Project'} / ${issue.issueId}`}
        title={issue.title}
        description={`Reported by ${issue.reportedBy?.name || 'a team member'} · ${formatDate(issue.createdAt)}`}
        action={
          <div className="flex flex-wrap gap-2">
            {role === 'tester' && issue.type !== 'Bug' && (
              <Link
                to={`/report-bug?projectId=${projectId}&relatedTask=${issue._id}`}
                className="inline-flex items-center gap-2 rounded-lg border border-purple-200 bg-purple-50 px-3.5 py-2 text-sm font-medium text-purple-700 hover:bg-purple-100"
              >
                Report Linked Bug
              </Link>
            )}
            {isAssignedDev && (issue.status === 'In Progress' || issue.status === 'Reopened') && (
              <Button
                variant="secondary"
                onClick={() => {
                  setImplDraft(issue.implementationNotes || '');
                  setNotesDraft(issue.resolutionNotes || '');
                  setPrDraft(issue.prUrl || '');
                  setEditingNotes(true);
                }}
              >
                <Pencil size={15} /> Development & resolution notes
              </Button>
            )}
            {manager && (
              <>
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  <Pencil size={15} /> Edit
                </Button>
                <Button
                  variant="danger"
                  disabled={deleteMutation.isPending}
                  onClick={() => {
                    if (window.confirm(`Delete ${issue.issueId}? This cannot be undone.`)) {
                      deleteMutation.mutate();
                    }
                  }}
                >
                  <Trash2 size={15} /> Delete
                </Button>
              </>
            )}
          </div>
        }
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(310px,0.8fr)]">
        <div className="space-y-5">
          <section className="rounded-xl border border-line bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={issue.status} />
              <PriorityLabel priority={issue.priority} />
              {issue.severity && (
                <span className="rounded bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700">
                  Severity: {issue.severity}
                </span>
              )}
              {issue.reproducibility && (
                <span className="rounded bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                  {issue.reproducibility}
                </span>
              )}
              <span className="rounded bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                {issue.type}
              </span>
              {issue.testAttempt > 0 && (
                <span className="rounded bg-purple-50 px-2.5 py-1 text-[11px] font-medium text-purple-700">
                  Test attempt #{issue.testAttempt}
                </span>
              )}
              {issue.reopenCount > 0 && (
                <span className="rounded bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700">
                  Reopened {issue.reopenCount}×
                </span>
              )}
              {issue.legacyResolution && (
                <span className="rounded bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                  Legacy resolution
                </span>
              )}
            </div>

            <h2 className="mt-5 text-sm font-semibold">Description</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
              {issue.description}
            </p>

            {[
              ['Acceptance criteria', issue.acceptanceCriteria],
              ['Affected module', issue.affectedModule],
              ['Preconditions', issue.preconditions],
              ['Steps to reproduce', issue.reproductionSteps],
              ['Expected behavior', issue.expectedBehavior],
              ['Actual behavior', issue.actualBehavior],
              ['Testing environment', [issue.environment, issue.appVersion].filter(Boolean).join(' · ')],
              ['Suggested priority', issue.suggestedPriority],
              ['Implementation notes', issue.implementationNotes],
              ['Developer resolution notes', issue.resolutionNotes],
              ['Testing instructions', issue.testingInstructions],
              ['Testing feedback', issue.testingFeedback],
            ]
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label} className="mt-5 border-t border-slate-100 pt-4">
                  <h3 className="text-sm font-semibold">{label}</h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                    {value}
                  </p>
                </div>
              ))}

            {(issue.testingAppUrl || project?.testingUrl) && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <h3 className="text-sm font-semibold">Application testing URL</h3>
                <a
                  href={issue.testingAppUrl || project?.testingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-block break-all text-sm text-brand hover:underline"
                >
                  {issue.testingAppUrl || project?.testingUrl}
                </a>
              </div>
            )}

            {issue.prUrl && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <h3 className="text-sm font-semibold">Commit / Pull Request</h3>
                <a
                  href={issue.prUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-block break-all text-sm text-brand hover:underline"
                >
                  {issue.prUrl}
                </a>
              </div>
            )}

            {issue.relatedTask && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <h3 className="text-sm font-semibold">Related development task</h3>
                <Link
                  to={`/issues/${issue.relatedTask._id || issue.relatedTask.id}`}
                  className="mt-1 inline-block text-sm font-medium text-brand hover:underline"
                >
                  {issue.relatedTask.issueId} · {issue.relatedTask.title}
                </Link>
              </div>
            )}

            {issue.linkedBugs?.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <h3 className="text-sm font-semibold">Linked bugs ({issue.linkedBugs.length})</h3>
                <ul className="mt-2 space-y-2">
                  {issue.linkedBugs.map((bug) => (
                    <li key={bug._id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                      <Link to={`/issues/${bug._id}`} className="font-medium text-brand hover:underline">
                        {bug.issueId} · {bug.title}
                      </Link>
                      <StatusBadge status={bug.status} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {issue.submissions?.length > 0 && (
            <section className="rounded-xl border border-line bg-white p-5 sm:p-6">
              <h2 className="font-semibold">Submission history ({issue.submissions.length})</h2>
              <ul className="mt-4 space-y-3">
                {issue.submissions.map((sub) => (
                  <li key={sub._id} className="rounded-lg border border-slate-100 bg-slate-50 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-ink">
                        Attempt #{sub.attemptNumber} · {sub.submittedBy?.name || 'Developer'}
                      </span>
                      <time className="text-muted">
                        {new Date(sub.submittedAt).toLocaleString()}
                      </time>
                    </div>
                    <p className="mt-2 text-slate-700">
                      <strong>Summary:</strong> {sub.implementationSummary}
                    </p>
                    <p className="mt-1 text-slate-600">
                      <strong>Testing instructions:</strong> {sub.testingInstructions}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <TestCasesSection
            issue={issue}
            testCases={issue.testCases || []}
            testExecutions={issue.testExecutions || []}
            role={role}
            userId={user?.id}
            onRefresh={refreshIssueData}
          />

          <section className="rounded-xl border border-line bg-white p-5 sm:p-6">
            <h2 className="font-semibold">Activity History</h2>
            {issue.activities?.length ? (
              <ol className="relative mt-5 border-l border-slate-200 pl-4">
                {issue.activities.map((activity) => (
                  <ActivityLabel key={activity._id} activity={activity} />
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-muted">No activity recorded yet.</p>
            )}
          </section>

          <IssueComments issueId={issueId} />
        </div>

        <aside className="space-y-5">
          <section className="space-y-4 rounded-xl border border-line bg-white p-5">
            <h2 className="font-semibold">Workflow & assignments</h2>

            {manager ? (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium">Assigned Developer</span>
                  <select
                    className="field-control"
                    value={developer?.id || developer?._id || ''}
                    disabled={devAssignMutation.isPending || membersQuery.isLoading}
                    onChange={(event) => devAssignMutation.mutate(event.target.value || null)}
                  >
                    <option value="">Unassigned</option>
                    {developers.map((member) => {
                      const uid = member.user.id || member.user._id;
                      return (
                        <option key={uid} value={uid}>
                          {member.user.name} · {member.user.email}
                        </option>
                      );
                    })}
                  </select>
                  {!membersQuery.isLoading && developers.length === 0 && (
                    <span className="mt-1 block text-xs text-amber-700">
                      Add a Developer in Team Management to assign.
                    </span>
                  )}
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium">Assigned Tester</span>
                  <select
                    className="field-control"
                    value={tester?.id || tester?._id || ''}
                    disabled={testerAssignMutation.isPending || membersQuery.isLoading}
                    onChange={(event) => testerAssignMutation.mutate(event.target.value || null)}
                  >
                    <option value="">Unassigned</option>
                    {testers.map((member) => {
                      const uid = member.user.id || member.user._id;
                      return (
                        <option key={uid} value={uid}>
                          {member.user.name} · {member.user.email}
                        </option>
                      );
                    })}
                  </select>
                  {!membersQuery.isLoading && testers.length === 0 && (
                    <span className="mt-1 block text-xs text-amber-700">
                      Add a Tester in Team Management to assign.
                    </span>
                  )}
                </label>
              </>
            ) : (
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-medium text-muted">Assigned Developer</p>
                  <p className="mt-1 text-sm font-medium">{developer?.name || 'Unassigned'}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted">Assigned Tester</p>
                  <p className="mt-1 text-sm font-medium">{tester?.name || 'Unassigned'}</p>
                </div>
              </div>
            )}

            {transitions.length > 0 && (
              <div className="space-y-2 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Available actions ({role})
                </p>
                <div className="flex flex-col gap-2">
                  {transitions.map((nextStatus) => {
                    const isDanger = nextStatus === 'Reopened';
                    const isPrimary =
                      nextStatus === 'Closed' ||
                      nextStatus === 'Verified' ||
                      nextStatus === 'Ready for Testing';
                    const Icon =
                      nextStatus === 'In Progress' || nextStatus === 'Testing'
                        ? Play
                        : nextStatus === 'Verified' || nextStatus === 'Closed'
                          ? ShieldCheck
                          : nextStatus === 'Reopened'
                            ? XCircle
                            : Send;

                    return (
                      <Button
                        key={nextStatus}
                        variant={isDanger ? 'danger' : isPrimary ? 'primary' : 'secondary'}
                        className="w-full justify-center"
                        disabled={statusMutation.isPending}
                        onClick={() => triggerTransition(nextStatus)}
                      >
                        <Icon size={15} />
                        {nextStatus === 'In Progress' && issue.status === 'Reopened'
                          ? 'Fix Reopened Issue'
                          : nextStatus === 'In Progress'
                            ? 'Start Working'
                            : nextStatus === 'Ready for Testing'
                              ? 'Submit for Testing'
                              : nextStatus === 'Testing'
                                ? 'Start Testing'
                                : nextStatus === 'Verified'
                                  ? 'Verify Fix'
                                  : nextStatus === 'Closed'
                                    ? 'Approve & Close'
                                    : nextStatus === 'Reopened' && role === 'tester'
                                      ? 'Reject Fix'
                                      : 'Reopen Issue'}
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
              <span className="flex items-center gap-2 text-muted">
                <CalendarClock size={16} /> Deadline
              </span>
              <span className={issue.isOverdue ? 'font-medium text-red-600' : 'text-slate-700'}>
                {formatDate(issue.deadline)}
              </span>
            </div>
            {issue.isOverdue && (
              <p className="text-xs font-medium text-red-600">This issue is overdue.</p>
            )}
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">Comments</span>
              <span>{issue.commentCount ?? 0}</span>
            </div>
          </section>

          <section className="rounded-xl border border-line bg-white p-5">
            <h2 className="font-semibold">Project & assignees</h2>
            {projectQuery.isLoading ? (
              <Spinner label="Loading project" />
            ) : projectQuery.isError ? (
              <ErrorState message="Project details unavailable." />
            ) : (
              <Link
                to={`/projects/${projectId}`}
                className="mt-4 flex items-center justify-between rounded-lg bg-slate-50 p-3 hover:bg-blue-50"
              >
                <span>
                  <span className="block text-sm font-medium">{project?.name}</span>
                  <span className="mt-1 block font-mono text-xs text-muted">{project?.key}</span>
                </span>
                <span className="text-sm text-brand">Open</span>
              </Link>
            )}
            {developer && (
              <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-green-100 text-xs font-semibold text-green-800">
                  {initials(developer.name)}
                </span>
                <span>
                  <span className="block text-sm font-medium">{developer.name}</span>
                  <span className="block text-xs text-muted">Assigned developer</span>
                </span>
              </div>
            )}
            {tester && (
              <div className="mt-3 flex items-center gap-3 border-t border-slate-100 pt-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-purple-100 text-xs font-semibold text-purple-800">
                  {initials(tester.name)}
                </span>
                <span>
                  <span className="block text-sm font-medium">{tester.name}</span>
                  <span className="block text-xs text-muted">Assigned tester</span>
                </span>
              </div>
            )}
            {isAssignedTester && issue.status === 'Testing' && (
              <p className="mt-4 rounded-lg bg-purple-50 p-3 text-xs text-purple-800">
                Execute all required test cases below before verifying this fix.
              </p>
            )}
          </section>
        </aside>
      </div>

      {editing && (
        <Modal title="Edit issue" onClose={() => setEditing(false)}>
          <IssueForm
            editing
            initialValues={issue}
            onCancel={() => setEditing(false)}
            submitting={editMutation.isPending}
            onSubmit={(values) => editMutation.mutate(values)}
          />
        </Modal>
      )}

      {editingNotes && (
        <Modal title="Development & resolution notes" onClose={() => setEditingNotes(false)}>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              editMutation.mutate({
                ...(implDraft.trim() ? { implementationNotes: implDraft.trim() } : {}),
                ...(notesDraft.trim() ? { resolutionNotes: notesDraft.trim() } : {}),
                prUrl: prDraft.trim(),
              });
            }}
          >
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Implementation notes (optional)</span>
              <textarea
                className="field-control min-h-20 resize-y"
                value={implDraft}
                onChange={(event) => setImplDraft(event.target.value)}
                placeholder="Summarize technical changes made..."
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Resolution notes</span>
              <textarea
                className="field-control min-h-24 resize-y"
                value={notesDraft}
                onChange={(event) => setNotesDraft(event.target.value)}
                placeholder="Document your fix for QA verification..."
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">GitHub commit / PR URL (optional)</span>
              <input
                type="url"
                className="field-control"
                value={prDraft}
                onChange={(event) => setPrDraft(event.target.value)}
                placeholder="https://github.com/org/repo/pull/42"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditingNotes(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={editMutation.isPending || (!implDraft.trim() && !notesDraft.trim() && !prDraft.trim())}
              >
                Save notes
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {pendingDialog && (
        <ResolutionNoteDialog
          mode={pendingDialog.mode}
          initialValue={pendingDialog.initialValue}
          projectTestingUrl={issue.testingAppUrl || project?.testingUrl || ''}
          initialPrUrl={issue.prUrl || ''}
          submitting={statusMutation.isPending}
          onCancel={() => setPendingDialog(null)}
          onSubmit={(values) =>
            statusMutation.mutate({ status: pendingDialog.status, ...values })
          }
        />
      )}
    </>
  );
}
