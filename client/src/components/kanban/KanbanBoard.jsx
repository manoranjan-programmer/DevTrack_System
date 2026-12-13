import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  defaultKeyboardCoordinateGetter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, ClipboardCheck, GripVertical, MessageSquare, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { getApiErrorMessage } from '../../services/api.js';
import { createIssue, getAllIssues, updateIssueStatus } from '../../services/issueService.js';
import { getAllProjects } from '../../services/projectService.js';
import { formatDate, getProjectRole, initials } from '../../utils/format.js';
import { allowedStatusTransitions, BOARD_STATUSES } from '../../utils/lifecycle.js';
import { Button, ErrorState, Modal, Spinner } from '../common/Primitives.jsx';
import { useToast } from '../common/Toast.jsx';
import IssueForm from '../issues/IssueForm.jsx';
import { PriorityLabel } from '../issues/IssueTable.jsx';
import ResolutionNoteDialog from '../issues/ResolutionNoteDialog.jsx';

const boardQueryKey = ['issues', 'kanban'];

const columnBorderColors = {
  Open: 'border-t-blue-500',
  Assigned: 'border-t-sky-500',
  'In Progress': 'border-t-violet-500',
  'Ready for Testing': 'border-t-indigo-500',
  Testing: 'border-t-amber-500',
  Verified: 'border-t-emerald-500',
  Reopened: 'border-t-rose-500',
  Closed: 'border-t-slate-500',
};

function BoardColumn({ status, issues, children }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const borderColor = columnBorderColors[status] || 'border-t-slate-400';
  return (
    <section
      ref={setNodeRef}
      aria-label={`${status} issues`}
      className={`flex min-h-[420px] w-[82vw] max-w-[310px] shrink-0 snap-start flex-col rounded-xl border border-line border-t-[3px] bg-slate-50/80 p-3 transition sm:w-[285px] ${borderColor} ${isOver ? 'bg-blue-50/70 ring-2 ring-blue-200' : ''}`}
    >
      <div className="mb-3 flex items-center justify-between px-1">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink">{status}</h2>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-muted">
          {issues.length}
        </span>
      </div>
      <div className="space-y-3">{children}</div>
      {issues.length === 0 && (
        <p className="mt-8 text-center text-xs text-slate-400">Drop issues here</p>
      )}
    </section>
  );
}

function IssueCard({ issue, projectRole, userId, onStatusChange }) {
  const transitions = allowedStatusTransitions(issue, projectRole, userId);
  const canMove = transitions.length > 0;
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: issue._id,
    disabled: !canMove,
  });
  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: isDragging ? 10 : undefined,
      }
    : undefined;

  const developer = issue.assignedDeveloper || issue.assignedTo;
  const tester = issue.assignedTester;
  const tcSummary = issue.testCaseSummary;

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`rounded-lg border border-line bg-white p-3.5 shadow-sm transition hover:border-blue-200 hover:shadow ${isDragging ? 'opacity-50' : ''} ${canMove ? 'cursor-grab active:cursor-grabbing' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          {canMove && (
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Drag ${issue.issueId} to another status`}
              title="Drag to change status"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <GripVertical size={15} />
            </button>
          )}
          <Link
            to={`/issues/${issue._id}`}
            onClick={(event) => event.stopPropagation()}
            className="truncate font-mono text-[11px] font-semibold text-brand hover:underline"
          >
            {issue.issueId}
          </Link>
        </div>
        <PriorityLabel priority={issue.priority} />
      </div>

      <Link
        to={`/issues/${issue._id}`}
        onClick={(event) => event.stopPropagation()}
        className="mt-2 block text-sm font-medium leading-5 text-ink hover:text-brand"
      >
        {issue.title}
      </Link>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="truncate rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
          {issue.type}
        </span>
        <div className="flex items-center gap-1">
          {developer ? (
            <span
              className="flex h-6 w-6 items-center justify-center rounded-full bg-green-100 text-[9px] font-semibold text-green-800"
              title={`Developer: ${developer.name}`}
            >
              {initials(developer.name)}
            </span>
          ) : (
            <span className="text-[10px] text-slate-400">No dev</span>
          )}
          {tester && (
            <span
              className="flex h-6 w-6 items-center justify-center rounded-full bg-purple-100 text-[9px] font-semibold text-purple-800"
              title={`Tester: ${tester.name}`}
            >
              {initials(tester.name)}
            </span>
          )}
        </div>
      </div>

      {tcSummary && tcSummary.total > 0 && (
        <div className="mt-2 flex items-center gap-1.5 text-[11px] text-purple-700">
          <ClipboardCheck size={12} />
          <span>
            Tests: {tcSummary.passed}/{tcSummary.total} passed
            {tcSummary.failed > 0 ? ` (${tcSummary.failed} failed)` : ''}
          </span>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px]">
        <span
          className={`inline-flex items-center gap-1 ${issue.isOverdue ? 'font-medium text-red-600' : 'text-slate-500'}`}
        >
          <CalendarClock size={13} /> {issue.isOverdue ? 'Overdue · ' : ''}
          {formatDate(issue.deadline)}
        </span>
        <span className="inline-flex items-center gap-1 text-slate-400">
          <MessageSquare size={13} /> {issue.commentCount ?? 0}
        </span>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-[10px] text-muted">{issue.project?.key}</span>
        {canMove && (
          <label className="flex items-center gap-1">
            <span className="sr-only">Change status for {issue.issueId}</span>
            <select
              aria-label={`Change status for ${issue.issueId}`}
              className="max-w-36 rounded border border-line bg-white px-1.5 py-1 text-[10px] text-slate-600"
              value=""
              onChange={(event) => {
                if (event.target.value) onStatusChange(issue, event.target.value);
              }}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <option value="">Move to…</option>
              {transitions.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </article>
  );
}

export default function KanbanBoard() {
  const [creating, setCreating] = useState(false);
  const [typeFilter, setTypeFilter] = useState('all');
  const [pendingTransition, setPendingTransition] = useState(null);
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { selectedProjectId, currentRole } = useWorkspace();
  const { notify } = useToast();
  const canCreate = currentRole === 'manager' || currentRole === 'tester';

  const issuesQuery = useQuery({
    queryKey: boardQueryKey,
    queryFn: getAllIssues,
  });
  const projectsQuery = useQuery({
    queryKey: ['projects', 'all'],
    queryFn: getAllProjects,
  });

  const projectsById = useMemo(
    () => new Map((projectsQuery.data?.data ?? []).map((project) => [String(project._id), project])),
    [projectsQuery.data],
  );

  const issues = useMemo(() => {
    const allIssues = issuesQuery.data?.data ?? [];
    const scoped = selectedProjectId
      ? allIssues.filter(
          (issue) => String(issue.project?.id || issue.project?._id) === String(selectedProjectId),
        )
      : allIssues;
    if (typeFilter === 'tasks') return scoped.filter((issue) => issue.type !== 'Bug');
    if (typeFilter === 'bugs') return scoped.filter((issue) => issue.type === 'Bug');
    if (typeFilter !== 'all') return scoped.filter((issue) => issue.type === typeFilter);
    return scoped;
  }, [issuesQuery.data, selectedProjectId, typeFilter]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: defaultKeyboardCoordinateGetter }),
  );

  const createMutation = useMutation({
    mutationFn: createIssue,
    onSuccess: async (issue) => {
      await queryClient.invalidateQueries({ queryKey: ['issues'] });
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['project-analytics'] });
      setCreating(false);
      notify(`${issue.issueId} created.`);
    },
    onError: (error) => notify(getApiErrorMessage(error, 'Could not create issue.'), 'error'),
  });

  const statusMutation = useMutation({
    mutationFn: ({
      issueId,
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
    onMutate: async ({ issueId, status }) => {
      await queryClient.cancelQueries({ queryKey: boardQueryKey });
      const previous = queryClient.getQueryData(boardQueryKey);
      queryClient.setQueryData(
        boardQueryKey,
        (current) =>
          current && {
            ...current,
            data: current.data.map((issue) => (issue._id === issueId ? { ...issue, status } : issue)),
          },
      );
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(boardQueryKey, context.previous);
      notify(getApiErrorMessage(error, 'The status change was rejected.'), 'error');
    },
    onSuccess: (issue) => notify(`${issue.issueId} moved to ${issue.status}.`),
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['issues'] }),
        queryClient.invalidateQueries({ queryKey: ['my-issues'] }),
        queryClient.invalidateQueries({ queryKey: ['testing-queue'] }),
        queryClient.invalidateQueries({ queryKey: ['approvals'] }),
        queryClient.invalidateQueries({ queryKey: ['manager-submissions'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['project'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['project-analytics'] }),
      ]);
    },
  });

  function resolveTransition(issue, status) {
    const project = projectsById.get(String(issue.project?.id || issue.project?._id));
    const role = getProjectRole(project, user?.id);
    if (!allowedStatusTransitions(issue, role, user?.id).includes(status)) {
      notify('You cannot move this issue to that status.', 'error');
      return;
    }
    if (status === 'Ready for Testing') {
      setPendingTransition({ issue, status, mode: 'resolution' });
      return;
    }
    if (status === 'Reopened') {
      setPendingTransition({
        issue,
        status,
        mode: role === 'tester' ? 'feedback' : 'reopen',
      });
      return;
    }
    statusMutation.mutate({ issueId: issue._id, status });
  }

  function handleDragEnd(event) {
    const { active, over } = event;
    if (!over) return;
    const issue = issues.find((item) => item._id === active.id);
    if (!issue || issue.status === over.id) return;
    resolveTransition(issue, String(over.id));
  }

  if (issuesQuery.isLoading || projectsQuery.isLoading) return <Spinner label="Loading Kanban board" />;
  if (issuesQuery.isError || projectsQuery.isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(
          issuesQuery.error || projectsQuery.error,
          'Could not load the board.',
        )}
      />
    );
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-brand">Workflow</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Kanban board</h1>
          <p className="mt-2 text-sm text-muted">
            Track issues from report through developer fix, QA verification, and manager closure.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter board by issue type"
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
          >
            <option value="all">All Types</option>
            <option value="tasks">Development Tasks</option>
            <option value="bugs">Bug Issues</option>
            <option value="Task">Task</option>
            <option value="Feature Request">Feature Request</option>
            <option value="Improvement">Improvement</option>
            <option value="Bug">Bug</option>
          </select>
          {canCreate && (
            <Button onClick={() => setCreating(true)}>
              <Plus size={16} /> {currentRole === 'tester' ? 'Report bug' : 'New issue'}
            </Button>
          )}
        </div>
      </div>

      {issues.length === 0 ? (
        <ErrorOrEmptyBoard canCreate={canCreate} onCreate={() => setCreating(true)} />
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
          <div className="flex snap-x snap-mandatory items-start gap-4 overflow-x-auto pb-4">
            {BOARD_STATUSES.map((status) => {
              const columnIssues = issues.filter((issue) =>
                status === 'Closed'
                  ? issue.status === 'Closed' || issue.status === 'Resolved'
                  : issue.status === status,
              );
              return (
                <BoardColumn key={status} status={status} issues={columnIssues}>
                  {columnIssues.map((issue) => {
                    const project = projectsById.get(String(issue.project?.id || issue.project?._id));
                    return (
                      <IssueCard
                        key={issue._id}
                        issue={issue}
                        projectRole={getProjectRole(project, user?.id)}
                        userId={user?.id}
                        onStatusChange={resolveTransition}
                      />
                    );
                  })}
                </BoardColumn>
              );
            })}
          </div>
        </DndContext>
      )}

      {creating && (
        <Modal title="Create issue" onClose={() => setCreating(false)}>
          <IssueForm
            projects={projectsQuery.data?.data ?? []}
            initialValues={selectedProjectId ? { projectId: selectedProjectId } : {}}
            onCancel={() => setCreating(false)}
            submitting={createMutation.isPending}
            onSubmit={(values) => createMutation.mutate(values)}
          />
        </Modal>
      )}

      {pendingTransition && (
        <ResolutionNoteDialog
          mode={pendingTransition.mode}
          initialValue={pendingTransition.issue.resolutionNotes || ''}
          projectTestingUrl={
            pendingTransition.issue.testingAppUrl ||
            projectsById.get(
              String(pendingTransition.issue.project?.id || pendingTransition.issue.project?._id),
            )?.testingUrl ||
            ''
          }
          initialPrUrl={pendingTransition.issue.prUrl || ''}
          submitting={statusMutation.isPending}
          onCancel={() => setPendingTransition(null)}
          onSubmit={(values) => {
            statusMutation.mutate(
              { issueId: pendingTransition.issue._id, status: pendingTransition.status, ...values },
              { onSettled: () => setPendingTransition(null) },
            );
          }}
        />
      )}
    </>
  );
}

function ErrorOrEmptyBoard({ canCreate, onCreate }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-white px-6 py-16 text-center">
      <h2 className="text-base font-semibold">Your board is clear</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">
        {canCreate
          ? 'Create an issue in one of your projects to start tracking work.'
          : 'Issues assigned to you or your project will appear here.'}
      </p>
      {canCreate && (
        <Button className="mt-5" onClick={onCreate}>
          <Plus size={16} /> Create an issue
        </Button>
      )}
    </div>
  );
}
