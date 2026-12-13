import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '../../context/AuthContext.jsx';
import { getProjectMembers } from '../../services/projectService.js';
import { getProjectRole, initials } from '../../utils/format.js';
import { Button } from '../common/Primitives.jsx';

const issueSchema = z.object({
  projectId: z.string().min(1, 'Select a project').optional(),
  title: z.string().trim().min(1, 'Enter an issue title').max(160),
  description: z.string().trim().min(1, 'Add a description').max(10000),
  acceptanceCriteria: z.string().max(5000).optional(),
  type: z.enum(['Bug', 'Feature Request', 'Improvement', 'Task']),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']),
  assignedDeveloper: z.string().optional(),
  assignedTester: z.string().optional(),
  reproductionSteps: z.string().max(10000).optional(),
  expectedBehavior: z.string().max(5000).optional(),
  actualBehavior: z.string().max(5000).optional(),
  deadline: z.string().optional(),
});

function SelectedMemberChip({ members, selectedId, roleTone }) {
  if (!selectedId) return null;
  const match = members.find((m) => String(m.user.id || m.user._id) === String(selectedId));
  if (!match) return null;
  return (
    <span className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-600">
      <span
        className={`flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-semibold ${roleTone}`}
      >
        {initials(match.user.name)}
      </span>
      {match.user.name}
    </span>
  );
}

export default function IssueForm({
  projects = [],
  initialValues = {},
  onSubmit,
  onCancel,
  submitting = false,
  editing = false,
  bugOnly = false,
}) {
  const { user } = useAuth();
  const initialProjectId = editing
    ? initialValues.projectId || initialValues.project?.id || undefined
    : initialValues.projectId || projects[0]?._id || '';
  const initialProject = projects.find((p) => String(p._id) === String(initialProjectId));
  const initialRole = getProjectRole(initialProject, user?.id);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(issueSchema),
    defaultValues: {
      projectId: initialProjectId,
      title: initialValues.title ?? '',
      description: initialValues.description ?? '',
      acceptanceCriteria: initialValues.acceptanceCriteria ?? '',
      type:
        initialValues.type ??
        (bugOnly || initialRole === 'tester' ? 'Bug' : 'Task'),
      priority: initialValues.priority ?? 'Medium',
      assignedDeveloper:
        initialValues.assignedDeveloper?.id ||
        initialValues.assignedDeveloper?._id ||
        initialValues.assignedTo?.id ||
        '',
      assignedTester:
        initialValues.assignedTester?.id || initialValues.assignedTester?._id || '',
      reproductionSteps: initialValues.reproductionSteps ?? '',
      expectedBehavior: initialValues.expectedBehavior ?? '',
      actualBehavior: initialValues.actualBehavior ?? '',
      deadline: initialValues.deadline?.slice(0, 10) ?? '',
    },
  });

  const activeProjectId = watch('projectId') || initialProjectId;
  const activeType = watch('type');
  const selectedDevId = watch('assignedDeveloper');
  const selectedTesterId = watch('assignedTester');

  const selectedProject = projects.find((p) => String(p._id) === String(activeProjectId));
  const projectRole = getProjectRole(selectedProject, user?.id);
  const manager = projectRole === 'manager';
  const canSubmitType = editing || projectRole === 'tester' || (projectRole === 'manager' && !bugOnly);
  const allowedTypes = editing
    ? ['Bug', 'Feature Request', 'Improvement', 'Task']
    : bugOnly
      ? ['Bug']
      : projectRole === 'tester'
        ? ['Bug', 'Feature Request', 'Improvement', 'Task']
        : ['Feature Request', 'Improvement', 'Task'];

  const membersQuery = useQuery({
    queryKey: ['project-members', activeProjectId],
    queryFn: () => getProjectMembers(activeProjectId),
    enabled: Boolean(activeProjectId && manager),
  });

  useEffect(() => {
    if (!editing) {
      setValue('assignedDeveloper', '');
      setValue('assignedTester', '');
      if (projectRole === 'manager' && watch('type') === 'Bug') {
        setValue('type', 'Task');
      } else if (projectRole === 'tester' && bugOnly) {
        setValue('type', 'Bug');
      }
    }
  }, [activeProjectId, bugOnly, editing, projectRole, setValue, watch]);

  const members = membersQuery.data ?? [];
  const developers = members.filter((member) => member.role === 'developer');
  const testers = members.filter((member) => member.role === 'tester');

  function submit(values) {
    const payload = {
      ...values,
      deadline: values.deadline ? new Date(`${values.deadline}T00:00:00.000Z`).toISOString() : null,
    };
    if (editing) {
      delete payload.projectId;
      delete payload.assignedDeveloper;
      delete payload.assignedTester;
    } else if (manager) {
      payload.assignedDeveloper = values.assignedDeveloper || null;
      payload.assignedTester = values.assignedTester || null;
    } else {
      delete payload.assignedDeveloper;
      delete payload.assignedTester;
    }
    onSubmit(payload);
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit(submit)} noValidate>
      {!editing && (
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Project</span>
          <select className="field-control" {...register('projectId')}>
            <option value="">Select a project</option>
            {projects.map((project) => (
              <option key={project._id} value={project._id}>
                {project.name} ({project.key})
              </option>
            ))}
          </select>
          {errors.projectId && <span className="field-error">{errors.projectId.message}</span>}
        </label>
      )}

      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Title</span>
        <input
          className="field-control"
          placeholder="Describe the issue briefly"
          {...register('title')}
        />
        {errors.title && <span className="field-error">{errors.title.message}</span>}
      </label>

      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Description</span>
        <textarea
          className="field-control min-h-24 resize-y"
          placeholder="What happened? Include useful context."
          {...register('description')}
        />
        {errors.description && <span className="field-error">{errors.description.message}</span>}
      </label>

      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">
          Acceptance criteria <span className="font-normal text-muted">(optional)</span>
        </span>
        <textarea
          className="field-control min-h-16 resize-y"
          placeholder="Define the conditions required for QA verification and closure."
          {...register('acceptanceCriteria')}
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Type</span>
          <select className="field-control" {...register('type')}>
            {allowedTypes.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Priority</span>
          <select className="field-control" {...register('priority')}>
            {['Low', 'Medium', 'High', 'Critical'].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Deadline</span>
          <input type="date" className="field-control" {...register('deadline')} />
        </label>
      </div>

      {!editing && manager && (
        <div className="grid gap-4 rounded-lg border border-line bg-slate-50/70 p-3.5 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Assigned Developer</span>
            <select className="field-control" {...register('assignedDeveloper')}>
              <option value="">Unassigned</option>
              {developers.map((member) => {
                const uid = member.user.id || member.user._id;
                return (
                  <option key={uid} value={uid}>
                    {member.user.name} ({member.user.email})
                  </option>
                );
              })}
            </select>
            <SelectedMemberChip
              members={developers}
              selectedId={selectedDevId}
              roleTone="bg-green-100 text-green-800"
            />
            {!membersQuery.isLoading && developers.length === 0 && (
              <span className="mt-1 block text-xs text-amber-700">
                No developers in this project yet. Add a Developer in Team Management.
              </span>
            )}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Assigned Tester</span>
            <select className="field-control" {...register('assignedTester')}>
              <option value="">Unassigned</option>
              {testers.map((member) => {
                const uid = member.user.id || member.user._id;
                return (
                  <option key={uid} value={uid}>
                    {member.user.name} ({member.user.email})
                  </option>
                );
              })}
            </select>
            <SelectedMemberChip
              members={testers}
              selectedId={selectedTesterId}
              roleTone="bg-purple-100 text-purple-800"
            />
            {!membersQuery.isLoading && testers.length === 0 && (
              <span className="mt-1 block text-xs text-amber-700">
                No testers in this project yet. Add a Tester in Team Management.
              </span>
            )}
          </label>
        </div>
      )}

      {activeType === 'Bug' &&
        [
          ['reproductionSteps', 'Steps to reproduce'],
          ['expectedBehavior', 'Expected behavior'],
          ['actualBehavior', 'Actual behavior'],
        ].map(([field, label]) => (
          <label key={field} className="block">
            <span className="mb-1.5 block text-sm font-medium">
              {label} <span className="font-normal text-muted">(optional)</span>
            </span>
            <textarea className="field-control min-h-16 resize-y" {...register(field)} />
            {errors[field] && <span className="field-error">{errors[field].message}</span>}
          </label>
        ))}

      {!editing && !canSubmitType && activeProjectId && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Only users with the <strong>Tester</strong> role in this project can report bugs.
        </p>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={submitting || (!editing && (projects.length === 0 || !canSubmitType))}
        >
          {submitting ? 'Saving…' : editing ? 'Save changes' : bugOnly ? 'Report bug' : 'Create issue'}
        </Button>
      </div>
    </form>
  );
}
