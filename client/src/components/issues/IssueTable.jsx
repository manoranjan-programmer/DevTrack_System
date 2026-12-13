import { Link } from 'react-router-dom';
import { formatDate, initials } from '../../utils/format.js';

const statusStyles = {
  Open: 'bg-blue-50 text-blue-700',
  Assigned: 'bg-sky-50 text-sky-700',
  'In Progress': 'bg-violet-50 text-violet-700',
  'Ready for Testing': 'bg-indigo-50 text-indigo-700',
  Testing: 'bg-amber-50 text-amber-700',
  Verified: 'bg-emerald-50 text-emerald-700',
  Reopened: 'bg-rose-50 text-rose-700',
  Closed: 'bg-slate-100 text-slate-700',
  Resolved: 'bg-green-50 text-green-700',
};

const priorityStyles = {
  Critical: 'text-red-700',
  High: 'text-orange-700',
  Medium: 'text-amber-700',
  Low: 'text-slate-500',
};

export function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium ${statusStyles[status] || 'bg-slate-100 text-slate-600'}`}
    >
      {status}
    </span>
  );
}

export function PriorityLabel({ priority }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium ${priorityStyles[priority] || 'text-slate-500'}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {priority}
    </span>
  );
}

function AssigneeCell({ person, badgeTone }) {
  if (!person) return <span className="text-xs text-slate-400">Unassigned</span>;
  return (
    <span className="inline-flex items-center gap-2 text-xs text-slate-600">
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ${badgeTone}`}
      >
        {initials(person.name)}
      </span>
      <span className="max-w-28 truncate">{person.name}</span>
    </span>
  );
}

export default function IssueTable({ issues = [] }) {
  return (
    <>
      <div className="space-y-3 md:hidden">
        {issues.map((issue) => {
          const developer = issue.assignedDeveloper || issue.assignedTo;
          return (
            <Link
              key={issue._id}
              to={`/issues/${issue._id}`}
              className="block rounded-xl border border-line bg-white p-4 transition hover:border-blue-200"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-brand">{issue.issueId}</span>
                <StatusBadge status={issue.status} />
              </div>
              <p className="mt-2 text-sm font-medium text-ink">{issue.title}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted">
                <span>{issue.project?.key} · {issue.type}</span>
                <PriorityLabel priority={issue.priority} />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <AssigneeCell person={developer} badgeTone="bg-green-100 text-green-800" />
                  {issue.assignedTester && (
                    <AssigneeCell
                      person={issue.assignedTester}
                      badgeTone="bg-purple-100 text-purple-800"
                    />
                  )}
                </div>
                <span className={issue.isOverdue ? 'font-medium text-red-600' : 'text-slate-500'}>
                  {issue.isOverdue ? 'Overdue · ' : ''}
                  {formatDate(issue.deadline)}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="hidden overflow-hidden rounded-xl border border-line bg-white md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left">
          <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-5 py-3">Issue</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Priority</th>
              <th className="px-4 py-3">Developer</th>
              <th className="px-4 py-3">Tester</th>
              <th className="px-4 py-3">Deadline</th>
              <th className="px-4 py-3">Comments</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {issues.map((issue) => {
              const developer = issue.assignedDeveloper || issue.assignedTo;
              return (
                <tr key={issue._id} className="transition hover:bg-slate-50/70">
                  <td className="px-5 py-4">
                    <Link to={`/issues/${issue._id}`} className="block">
                      <span className="font-mono text-[11px] font-semibold text-brand">
                        {issue.issueId}
                      </span>
                      <span className="mt-1 block max-w-sm truncate text-sm font-medium text-ink hover:text-brand">
                        {issue.title}
                      </span>
                      <span className="mt-1 block text-xs text-muted">
                        {issue.project?.key} · {issue.type}
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge status={issue.status} />
                  </td>
                  <td className="px-4 py-4">
                    <PriorityLabel priority={issue.priority} />
                  </td>
                  <td className="px-4 py-4">
                    <AssigneeCell person={developer} badgeTone="bg-green-100 text-green-800" />
                  </td>
                  <td className="px-4 py-4">
                    <AssigneeCell
                      person={issue.assignedTester}
                      badgeTone="bg-purple-100 text-purple-800"
                    />
                  </td>
                  <td
                    className={`px-4 py-4 text-xs ${issue.isOverdue ? 'font-medium text-red-600' : 'text-slate-500'}`}
                  >
                    {issue.isOverdue && (
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide">
                        Overdue
                      </span>
                    )}
                    {formatDate(issue.deadline)}
                  </td>
                  <td className="px-4 py-4 text-xs text-muted">{issue.commentCount ?? 0}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
    </>
  );
}
