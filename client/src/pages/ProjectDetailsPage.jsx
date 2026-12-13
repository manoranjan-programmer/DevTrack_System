import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArrowLeft, CalendarDays, Pencil, Plus, Trash2, UsersRound, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  Button,
  EmptyState,
  ErrorState,
  Modal,
  PageHeader,
  RoleBadge,
  Spinner,
} from '../components/common/Primitives.jsx';
import { useToast } from '../components/common/Toast.jsx';
import ProjectForm from '../components/projects/ProjectForm.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getApiErrorMessage } from '../services/api.js';
import {
  addProjectMember,
  deleteProject,
  getProject,
  getProjectMembers,
  removeProjectMember,
  updateProject,
  updateProjectMemberRole,
} from '../services/projectService.js';
import { formatDate, initials, isProjectManager } from '../utils/format.js';

const addMemberSchema = z.object({
  email: z.string().trim().email('Enter a registered email address').max(254),
  role: z.enum(['developer', 'tester']),
});

function AddMemberForm({ onSubmit, submitting }) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(addMemberSchema),
    defaultValues: { email: '', role: 'developer' },
  });

  return (
    <form
      className="flex flex-col gap-2 sm:flex-row"
      onSubmit={handleSubmit(async (values) => {
        await onSubmit(values);
        reset({ email: '', role: values.role });
      })}
    >
      <label className="flex-1">
        <span className="sr-only">Member email</span>
        <input
          type="email"
          placeholder="member@example.com"
          className="field-control"
          {...register('email')}
        />
        {errors.email && <span className="field-error">{errors.email.message}</span>}
      </label>
      <label>
        <span className="sr-only">Project role</span>
        <select className="field-control sm:w-36" {...register('role')}>
          <option value="developer">Developer</option>
          <option value="tester">Tester</option>
        </select>
      </label>
      <Button type="submit" disabled={submitting}>
        <Plus size={16} /> Add member
      </Button>
    </form>
  );
}

export default function ProjectDetailsPage() {
  const { projectId } = useParams();
  const { user } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [roleFilter, setRoleFilter] = useState('all');

  const projectQuery = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => getProject(projectId),
  });
  const membersQuery = useQuery({
    queryKey: ['project-members', projectId],
    queryFn: () => getProjectMembers(projectId),
  });

  const manager = isProjectManager(projectQuery.data, user?.id);

  const afterChange = async (message) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['project', projectId] }),
      queryClient.invalidateQueries({ queryKey: ['project-members', projectId] }),
      queryClient.invalidateQueries({ queryKey: ['projects'] }),
      queryClient.invalidateQueries({ queryKey: ['team'] }),
      queryClient.invalidateQueries({ queryKey: ['issues'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['project-analytics', projectId] }),
    ]);
    notify(message);
  };

  const mutationOptions = {
    onError: (error) => notify(getApiErrorMessage(error), 'error'),
  };

  const addMutation = useMutation({
    mutationFn: ({ email, role }) => addProjectMember(projectId, email, role),
    onSuccess: (member) => afterChange(`${member.user.name} added as ${member.role}.`),
    ...mutationOptions,
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }) => updateProjectMemberRole(projectId, userId, role),
    onSuccess: (member) => afterChange(`Updated ${member.user.name} to ${member.role}.`),
    ...mutationOptions,
  });

  const removeMutation = useMutation({
    mutationFn: (userId) => removeProjectMember(projectId, userId),
    onSuccess: () => afterChange('Member removed and active issue assignments cleared.'),
    ...mutationOptions,
  });

  const updateMutation = useMutation({
    mutationFn: (values) => updateProject(projectId, values),
    onSuccess: async () => {
      await afterChange('Project settings saved.');
      setEditing(false);
    },
    ...mutationOptions,
  });

  const archiveMutation = useMutation({
    mutationFn: (status) => updateProject(projectId, { status }),
    onSuccess: () => afterChange('Project status updated.'),
    ...mutationOptions,
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteProject(projectId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      notify('Project deleted.');
      navigate('/projects', { replace: true });
    },
    ...mutationOptions,
  });

  if (projectQuery.isLoading) return <Spinner label="Loading project" />;
  if (projectQuery.isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(projectQuery.error, 'Project not found or access denied.')}
      />
    );
  }

  const project = projectQuery.data;
  const members = membersQuery.data ?? [];
  const filteredMembers = members.filter((member) => {
    if (roleFilter === 'developer') return member.role === 'developer';
    if (roleFilter === 'tester') return member.role === 'tester';
    return true;
  });

  return (
    <>
      <Link to="/projects" className="mb-5 inline-flex items-center gap-2 text-sm text-muted hover:text-brand">
        <ArrowLeft size={16} /> All projects
      </Link>
      <PageHeader
        eyebrow={`Project / ${project.key}`}
        title={project.name}
        description={project.description || 'No project description.'}
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/projects/${projectId}/analytics`}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
            >
              Analytics
            </Link>
            {manager && (
              <>
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  <Pencil size={15} /> Edit
                </Button>
                {project.status === 'active' && (
                  <Button
                    variant="secondary"
                    onClick={() => archiveMutation.mutate('completed')}
                    disabled={archiveMutation.isPending}
                  >
                    Mark Completed
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={() =>
                    archiveMutation.mutate(project.status === 'archived' ? 'active' : 'archived')
                  }
                  disabled={archiveMutation.isPending}
                >
                  <Archive size={15} /> {project.status === 'archived' ? 'Restore' : 'Archive'}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    if (
                      window.confirm(
                        'Delete this project and all its issues, test cases, comments, and activity? This cannot be undone.',
                      )
                    ) {
                      deleteMutation.mutate();
                    }
                  }}
                  disabled={deleteMutation.isPending}
                >
                  <Trash2 size={15} /> Delete
                </Button>
              </>
            )}
          </div>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Development tasks', project.totalDevTasks ?? 0],
          ['In progress / Testing', `${project.inProgressTasks ?? 0} / ${(project.readyForTestingTasks ?? 0) + (project.testingTasks ?? 0)}`],
          ['Closed tasks / Blocking bugs', `${project.closedTasks ?? 0} / ${project.unresolvedBlockingBugs ?? 0}`],
          ['Task completion', `${project.completionPercentage}%`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-line bg-white p-5">
            <p className="text-sm text-muted">{label}</p>
            <p className="mt-2 text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.55fr_0.75fr]">
        <section className="rounded-xl border border-line bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Team management</h2>
              <p className="mt-1 text-sm text-muted">{members.length} members on this project</p>
            </div>
            <Link to={`/issues?projectId=${projectId}`} className="text-sm font-medium text-brand hover:underline">
              View project issues
            </Link>
          </div>

          {manager && (
            <div className="mt-5 rounded-lg bg-slate-50 p-4">
              <p className="mb-3 text-sm font-medium">Add a registered developer or tester</p>
              <AddMemberForm
                onSubmit={(values) => addMutation.mutateAsync(values)}
                submitting={addMutation.isPending}
              />
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            {[
              ['all', `All Members (${members.length})`],
              ['developer', `Developers (${members.filter((m) => m.role === 'developer').length})`],
              ['tester', `Testers (${members.filter((m) => m.role === 'tester').length})`],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRoleFilter(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  roleFilter === key
                    ? 'bg-brand text-white'
                    : 'border border-line bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {membersQuery.isLoading ? (
            <Spinner label="Loading team" />
          ) : membersQuery.isError ? (
            <ErrorState message="Could not load project members." />
          ) : filteredMembers.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No members in this role"
                description="Add a registered user with this role or switch the filter."
              />
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                <thead className="border-b border-line bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Member</th>
                    <th className="px-3 py-2.5">Role</th>
                    <th className="px-3 py-2.5">Assigned</th>
                    <th className="px-3 py-2.5">Pending</th>
                    <th className="px-3 py-2.5">Completed</th>
                    <th className="px-3 py-2.5">Joined</th>
                    {manager && <th className="px-3 py-2.5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMembers.map((member) => {
                    const memberId = member.user?.id || member.user?._id;
                    return (
                      <tr key={memberId}>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-3">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                              {initials(member.user?.name)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-ink">{member.user?.name}</p>
                              <p className="truncate text-xs text-muted">{member.user?.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <RoleBadge role={member.role} />
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-700">
                          {member.assignedCount ?? 0}
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-700">
                          {member.pendingCount ?? 0}
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-700">
                          {member.completedCount ?? 0}
                        </td>
                        <td className="px-3 py-3 text-xs text-muted">
                          {formatDate(member.joinedAt)}
                        </td>
                        {manager && (
                          <td className="px-3 py-3 text-right">
                            {member.role !== 'manager' ? (
                              <div className="inline-flex items-center gap-2">
                                <select
                                  aria-label={`Change role for ${member.user?.name}`}
                                  className="rounded border border-line bg-white px-2 py-1 text-xs"
                                  value={member.role}
                                  disabled={roleMutation.isPending}
                                  onChange={(event) => {
                                    const nextRole = event.target.value;
                                    if (
                                      (member.pendingCount ?? 0) > 0 &&
                                      !window.confirm(
                                        `${member.user?.name} has active issue assignments. Changing role to ${nextRole} will unassign incompatible active tasks. Continue?`,
                                      )
                                    ) {
                                      return;
                                    }
                                    roleMutation.mutate({ userId: memberId, role: nextRole });
                                  }}
                                >
                                  <option value="developer">Developer</option>
                                  <option value="tester">Tester</option>
                                </select>
                                <button
                                  type="button"
                                  aria-label={`Remove ${member.user?.name}`}
                                  title="Remove member"
                                  className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `Remove ${member.user?.name} and clear their active issue assignments?`,
                                      )
                                    ) {
                                      removeMutation.mutate(memberId);
                                    }
                                  }}
                                >
                                  <X size={15} />
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Owner</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-line bg-white p-5">
          <h2 className="font-semibold">Project details</h2>
          <dl className="mt-5 space-y-4 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="flex items-center gap-2 text-muted">
                <CalendarDays size={16} /> Started
              </dt>
              <dd>{formatDate(project.startDate)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="flex items-center gap-2 text-muted">
                <CalendarDays size={16} /> Deadline
              </dt>
              <dd>{formatDate(project.deadline)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="flex items-center gap-2 text-muted">
                <UsersRound size={16} /> Owner
              </dt>
              <dd>{project.owner?.name || 'Project manager'}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted">Status</dt>
              <dd className="capitalize">{project.status}</dd>
            </div>
            {project.testingUrl && (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Testing URL</dt>
                <dd className="truncate">
                  <a
                    href={project.testingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-brand hover:underline"
                  >
                    {project.testingUrl}
                  </a>
                </dd>
              </div>
            )}
          </dl>
          <div className="mt-6 h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-brand" style={{ width: `${project.completionPercentage}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted">
            Completion is calculated from closed development tasks ({project.closedTasks ?? 0}/
            {project.totalDevTasks ?? 0}).
          </p>
        </section>
      </div>

      {editing && (
        <Modal title="Edit project" onClose={() => setEditing(false)}>
          <ProjectForm
            initialValues={project}
            editing
            onCancel={() => setEditing(false)}
            submitting={updateMutation.isPending}
            onSubmit={(values) => updateMutation.mutate(values)}
          />
        </Modal>
      )}
    </>
  );
}
