import { createContext, useContext, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from './AuthContext.jsx';
import { getAllProjects } from '../services/projectService.js';
import { getProjectRole } from '../utils/format.js';

const WorkspaceContext = createContext(null);

export function WorkspaceProvider({ children }) {
  const { user } = useAuth();
  const [selectedProjectId, setSelectedProjectId] = useState('');

  const projectsQuery = useQuery({
    queryKey: ['projects', 'workspace'],
    queryFn: getAllProjects,
    enabled: Boolean(user),
    staleTime: 30_000,
  });

  const value = useMemo(() => {
    const projects = projectsQuery.data?.data ?? [];
    const selectedProject =
      projects.find((project) => String(project._id) === String(selectedProjectId)) || null;

    let currentRole = null;
    if (selectedProject) {
      currentRole = getProjectRole(selectedProject, user?.id);
    } else if (projects.length > 0) {
      const roles = projects.map((project) => getProjectRole(project, user?.id));
      if (roles.includes('manager')) currentRole = 'manager';
      else if (roles.includes('tester') && !roles.includes('developer')) currentRole = 'tester';
      else if (roles.includes('developer')) currentRole = 'developer';
      else if (roles.includes('tester')) currentRole = 'tester';
    }

    return {
      projects,
      projectsLoading: projectsQuery.isLoading,
      selectedProjectId: selectedProject ? String(selectedProject._id) : '',
      setSelectedProjectId,
      selectedProject,
      currentRole: currentRole || 'manager',
      hasAnyRole: (targetRoles) => {
        if (selectedProject) return targetRoles.includes(currentRole);
        const allRoles = projects.map((project) => getProjectRole(project, user?.id));
        return allRoles.some((role) => targetRoles.includes(role));
      },
    };
  }, [projectsQuery.data, projectsQuery.isLoading, selectedProjectId, user?.id]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return context;
}
