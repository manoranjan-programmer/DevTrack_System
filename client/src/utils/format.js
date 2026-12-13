export function formatDate(value) {
  if (!value) return 'No deadline';
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(
    new Date(value),
  );
}

export function initials(name = '') {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('') || '?'
  );
}

export function getProjectRole(project, userId) {
  if (!project || !userId) return null;
  if (project.myRole) return project.myRole;
  const ownerId = project?.owner?.id || project?.owner?._id || project?.owner;
  if (ownerId && String(ownerId) === String(userId)) return 'manager';
  const member = (project.members ?? []).find((entry) => {
    const uid = entry.user?.id || entry.user?._id || entry.user;
    return uid && String(uid) === String(userId);
  });
  return member?.role || null;
}

export function isProjectManager(project, userId) {
  return getProjectRole(project, userId) === 'manager';
}

export function roleBadgeClasses(role) {
  if (role === 'manager') return 'border-blue-200 bg-blue-50 text-blue-700';
  if (role === 'developer') return 'border-green-200 bg-green-50 text-green-700';
  if (role === 'tester') return 'border-purple-200 bg-purple-50 text-purple-700';
  return 'border-slate-200 bg-slate-100 text-slate-600';
}
