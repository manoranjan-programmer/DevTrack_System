import { useQuery } from '@tanstack/react-query';
import { UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, PageHeader, RoleBadge, Spinner } from '../components/common/Primitives.jsx';
import { getApiErrorMessage } from '../services/api.js';
import { getProjectMembers, getProjects } from '../services/projectService.js';
import { initials } from '../utils/format.js';

async function loadTeams() {
  const response = await getProjects({ page: 1, limit: 50 });
  const projects = response.data;
  const teams = await Promise.all(
    projects.map(async (project) => ({
      project,
      members: await getProjectMembers(project._id),
    })),
  );
  return teams;
}

export default function TeamPage() {
  const query = useQuery({ queryKey: ['team'], queryFn: loadTeams });

  return (
    <>
      <PageHeader
        eyebrow="People"
        title="Team members"
        description="Browse people who share projects with you and their project-specific roles."
      />
      {query.isLoading ? (
        <Spinner label="Loading team members" />
      ) : query.isError ? (
        <ErrorState message={getApiErrorMessage(query.error, 'Could not load team members.')} />
      ) : null}
      {!query.isLoading && !query.isError && query.data?.length === 0 && (
        <EmptyState
          title="No team members yet"
          description="Create a project and add registered developers or testers to build your team."
        />
      )}
      <div className="space-y-5">
        {query.data?.map(({ project, members }) => (
          <section key={project._id} className="rounded-xl border border-line bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h2 className="font-semibold">{project.name}</h2>
                <p className="mt-1 font-mono text-xs text-muted">{project.key}</p>
              </div>
              <Link to={`/projects/${project._id}`} className="text-sm font-medium text-brand hover:underline">
                Manage team
              </Link>
            </div>
            <ul className="grid gap-px bg-slate-100 sm:grid-cols-2 xl:grid-cols-3">
              {members.map((member) => (
                <li
                  key={`${project._id}-${member.user.id || member.user._id}`}
                  className="flex items-center gap-3 bg-white px-5 py-4"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-800">
                    {initials(member.user.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{member.user.name}</span>
                    <span className="block truncate text-xs text-muted">{member.user.email}</span>
                  </span>
                  <RoleBadge role={member.role} />
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-2 border-t border-line px-5 py-3 text-xs text-muted">
              <UsersRound size={14} /> {members.length} members
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
