import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderKanban, Plus, Search, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, ErrorState, Modal, PageHeader, Spinner } from '../components/common/Primitives.jsx';
import { useToast } from '../components/common/Toast.jsx';
import ProjectForm from '../components/projects/ProjectForm.jsx';
import { getApiErrorMessage } from '../services/api.js';
import { createProject, getProjects } from '../services/projectService.js';
import { formatDate } from '../utils/format.js';

export default function ProjectsPage() {
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const query = useQuery({
    queryKey: ['projects', { search }],
    queryFn: () => getProjects({ search: search || undefined, page: 1, limit: 50 }),
  });
  const createMutation = useMutation({
    mutationFn: createProject,
    onSuccess: async (project) => {
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      notify(`${project.name} was created.`);
      setCreating(false);
    },
    onError: (error) => notify(getApiErrorMessage(error, 'Could not create project.'), 'error'),
  });

  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="Projects"
        description="Organize issues, ownership, and progress by project."
        action={<Button onClick={() => setCreating(true)}><Plus size={17} /> New project</Button>}
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <label className="relative block w-full max-w-sm">
          <span className="sr-only">Search projects</span>
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="field-control pl-9" placeholder="Search projects..." value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        {query.data?.pagination && <span className="text-sm text-muted">{query.data.pagination.total} projects</span>}
      </div>
      {query.isLoading ? <Spinner label="Loading projects" /> : query.isError ? <ErrorState message={getApiErrorMessage(query.error, 'Could not load projects.')} /> : null}
      {!query.isLoading && !query.isError && query.data?.data?.length === 0 && (
        <EmptyState title={search ? 'No matching projects' : 'No projects yet'} description={search ? 'Try another project name or key.' : 'Create a project to give your team a shared place to track issues.'} action={!search && <Button onClick={() => setCreating(true)}><Plus size={16} /> Create a project</Button>} />
      )}
      {!query.isLoading && !query.isError && query.data?.data?.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {query.data.data.map((project) => (
            <Link key={project._id} to={`/projects/${project._id}`} className="group rounded-xl border border-line bg-white p-5 transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-brand"><FolderKanban size={20} /></div>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${project.status === 'archived' ? 'bg-slate-100 text-slate-600' : 'bg-green-50 text-green-700'}`}>{project.status}</span>
              </div>
              <div className="mt-4 flex items-baseline gap-2">
                <h2 className="text-base font-semibold group-hover:text-brand">{project.name}</h2>
                <span className="font-mono text-xs font-medium text-slate-400">{project.key}</span>
              </div>
              <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 text-muted">{project.description || 'No description provided.'}</p>
              <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-brand" style={{ width: `${project.completionPercentage}%` }} />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-muted">
                <span>{project.completionPercentage}% resolved</span>
                <span>{project.resolvedIssues}/{project.totalIssues} issues</span>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5"><UsersRound size={14} /> {project.memberCount} members</span>
                <span>Due {formatDate(project.deadline)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
      {creating && (
        <Modal title="Create project" onClose={() => setCreating(false)}>
          <ProjectForm
            onCancel={() => setCreating(false)}
            submitting={createMutation.isPending}
            onSubmit={(values) => createMutation.mutate(values)}
          />
        </Modal>
      )}
    </>
  );
}
