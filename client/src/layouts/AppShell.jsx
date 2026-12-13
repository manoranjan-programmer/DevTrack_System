import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlignLeft,
  ArrowUpRight,
  BarChart3,
  Bell,
  Boxes,
  Bug,
  CheckSquare,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  ClipboardList,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  RotateCcw,
  Search,
  Settings,
  UsersRound,
  X,
} from 'lucide-react';
import { RoleBadge } from '../components/common/Primitives.jsx';
import { useToast } from '../components/common/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { getApiErrorMessage } from '../services/api.js';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationService.js';
import { initials } from '../utils/format.js';

function getNavLinks(role, selectedProjectId) {
  if (role === 'tester') {
    return [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
      { to: '/projects', label: 'My Projects', icon: Boxes },
      { to: '/testing-queue', label: 'Testing Queue', icon: ClipboardList },
      { to: '/report-bug', label: 'Report Bug', icon: PlusCircle },
      { to: '/my-reported-bugs', label: 'My Reported Bugs', icon: Bug },
      { to: '/test-cases', label: 'Test Cases', icon: ClipboardCheck },
      { to: '/test-history', label: 'Test History', icon: History },
      { to: '/board', label: 'Kanban Board', icon: AlignLeft },
    ];
  }
  if (role === 'developer') {
    return [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
      { to: '/projects', label: 'My Projects', icon: Boxes },
      { to: '/my-tasks', label: 'My Tasks', icon: CheckSquare },
      { to: '/my-issues', label: 'My Issues', icon: Bug },
      { to: '/my-submissions', label: 'My Submissions', icon: ClipboardCheck },
      { to: '/rejected-fixes', label: 'Rejected Fixes', icon: RotateCcw },
      { to: '/board', label: 'Kanban Board', icon: AlignLeft },
    ];
  }
  return [
    { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/projects', label: 'Projects', icon: Boxes },
    { to: '/development-tasks', label: 'Development Tasks', icon: PlusCircle },
    { to: '/submissions', label: 'Development Submissions', icon: ClipboardCheck },
    { to: '/reported-bugs', label: 'Reported Bugs', icon: Bug },
    { to: '/testing-queue', label: 'Testing Overview', icon: ClipboardList },
    { to: '/approvals', label: 'Approvals', icon: CheckSquare },
    { to: '/team', label: 'Team Members', icon: UsersRound },
    { to: '/board', label: 'Kanban Board', icon: AlignLeft },
    {
      to: selectedProjectId ? `/projects/${selectedProjectId}/analytics` : '/analytics',
      label: 'Analytics',
      icon: BarChart3,
    },
  ];
}

export default function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { user, signOut } = useAuth();
  const { projects, selectedProjectId, setSelectedProjectId, currentRole } = useWorkspace();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const notificationsQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: () => getNotifications({ limit: 15 }),
    enabled: Boolean(user),
    refetchInterval: 30_000,
  });

  const markReadMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllReadMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const notifications = notificationsQuery.data?.data ?? [];
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;

  const links = getNavLinks(currentRole, selectedProjectId);

  async function handleSignOut() {
    try {
      await signOut();
      navigate('/login', { replace: true });
    } catch (error) {
      notify(getApiErrorMessage(error, 'Could not sign out.'), 'error');
    }
  }

  function submitSearch(event) {
    event.preventDefault();
    navigate(`/issues?search=${encodeURIComponent(search.trim())}`);
  }

  const pageName =
    links.find((link) => location.pathname.startsWith(link.to))?.label ||
    (location.pathname.startsWith('/settings') ? 'Settings' : 'Workspace');

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {sidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-slate-950/30 lg:hidden"
          aria-label="Close navigation menu"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-white transition-transform lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center gap-3 border-b border-line px-5">
          <img
            src="/logo.png"
            alt="DevTrack logo"
            className="h-10 w-10 shrink-0 rounded-full bg-white object-cover"
          />
          <span className="text-base font-semibold tracking-tight text-ink">DevTrack</span>
          <button
            type="button"
            className="ml-auto rounded p-1 text-muted lg:hidden"
            aria-label="Close menu"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <div className="border-b border-slate-100 px-4 py-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Project Scope
            </span>
            <RoleBadge role={currentRole} />
          </div>
          <select
            aria-label="Select active project"
            className="h-9 w-full rounded-lg border border-line bg-slate-50 px-2.5 text-xs font-medium text-ink outline-none focus:border-blue-400 focus:bg-white"
            value={selectedProjectId}
            onChange={(event) => setSelectedProjectId(event.target.value)}
          >
            <option value="">All projects ({projects.length})</option>
            {projects.map((project) => (
              <option key={project._id} value={project._id}>
                {project.name} ({project.myRole || 'member'})
              </option>
            ))}
          </select>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-blue-50 text-brand'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-ink'
                }`
              }
            >
              <Icon size={18} strokeWidth={1.8} />
              {label}
            </NavLink>
          ))}
          <div className="my-4 border-t border-slate-100" />
          <NavLink
            to="/settings"
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isActive ? 'bg-blue-50 text-brand' : 'text-slate-600 hover:bg-slate-50 hover:text-ink'
              }`
            }
          >
            <Settings size={18} strokeWidth={1.8} />
            Settings
          </NavLink>
        </nav>

        <div className="border-t border-line p-3">
          <div className="flex items-center gap-3 rounded-lg p-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-800">
              {initials(user?.name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user?.name}</p>
              <p className="truncate text-xs text-muted">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-md p-2 text-muted hover:bg-slate-100 hover:text-ink"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <div className="min-h-screen lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-4 border-b border-line bg-white/95 px-4 backdrop-blur sm:px-7">
          <button
            type="button"
            className="rounded-lg p-2 text-muted hover:bg-slate-100 lg:hidden"
            aria-label="Open navigation menu"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu size={20} />
          </button>
          <div className="hidden items-center gap-2 text-sm text-muted sm:flex">
            <span>Workspace</span>
            <span>/</span>
            <span className="font-medium text-ink">{pageName}</span>
          </div>
          <form
            onSubmit={submitSearch}
            className="ml-auto flex max-w-sm flex-1 items-center sm:flex-none"
          >
            <label className="relative w-full">
              <span className="sr-only">Search issues</span>
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search issues..."
                className="h-9 w-full rounded-lg border border-line bg-slate-50 pl-9 pr-3 text-sm outline-none transition focus:border-blue-400 focus:bg-white sm:w-64"
              />
            </label>
          </form>
          <div className="relative">
            <button
              type="button"
              aria-label="Notifications"
              onClick={() => setNotifOpen((open) => !open)}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-slate-600 hover:bg-slate-50 hover:text-ink"
            >
              <Bell size={17} />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            {notifOpen && (
              <>
                <button
                  type="button"
                  aria-label="Close notifications"
                  className="fixed inset-0 z-20 cursor-default"
                  onClick={() => setNotifOpen(false)}
                />
                <div className="absolute right-0 z-30 mt-2 w-80 max-w-[90vw] rounded-xl border border-line bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-line px-4 py-3">
                    <span className="text-sm font-semibold text-ink">
                      Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllReadMutation.mutate()}
                        className="text-xs font-medium text-brand hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-8 text-center text-xs text-muted">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((notif) => (
                        <button
                          key={notif._id}
                          type="button"
                          onClick={() => {
                            if (!notif.read) markReadMutation.mutate(notif._id);
                            setNotifOpen(false);
                            if (notif.issue?._id) {
                              navigate(`/issues/${notif.issue._id}`);
                            } else if (notif.project?._id) {
                              navigate(`/projects/${notif.project._id}`);
                            }
                          }}
                          className={`block w-full px-4 py-3 text-left transition hover:bg-slate-50 ${
                            notif.read ? 'bg-white' : 'bg-blue-50/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-ink">{notif.title}</p>
                            {!notif.read && (
                              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand" />
                            )}
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                            {notif.message}
                          </p>
                          <time className="mt-1 block text-[10px] text-slate-400">
                            {new Date(notif.createdAt).toLocaleString()}
                          </time>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
          <NavLink
            to="/settings"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-800"
            aria-label="Open profile settings"
          >
            {initials(user?.name)}
          </NavLink>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-7 sm:px-7 lg:px-9">
          <Outlet />
        </main>
        <footer className="flex items-center justify-between border-t border-line px-7 py-4 text-xs text-slate-400">
          <span>DevTrack · Issue tracking & quality assurance</span>
          <span className="hidden items-center gap-1 sm:flex">
            <CircleHelp size={13} /> Help center <ArrowUpRight size={12} />
          </span>
          <ChevronDown className="sm:hidden" size={14} />
        </footer>
      </div>
    </div>
  );
}
