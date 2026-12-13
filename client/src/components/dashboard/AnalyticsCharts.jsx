import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const statusColors = { Open: '#3b82f6', 'In Progress': '#8b5cf6', Testing: '#f59e0b', Resolved: '#16a34a' };
const priorityColors = { Low: '#94a3b8', Medium: '#3b82f6', High: '#f59e0b', Critical: '#dc2626' };

export default function AnalyticsCharts({ statusData, priorityData, totalIssues, trends = [], workload = [] }) {
  return (
    <div className="mt-6 grid gap-5 xl:grid-cols-2">
      <section className="rounded-xl border border-line bg-white p-5">
        <div className="flex items-center justify-between">
          <div><h2 className="font-semibold">Issue status</h2><p className="mt-1 text-xs text-muted">Current issues in your projects</p></div>
        </div>
        {totalIssues === 0 ? <p className="py-16 text-center text-sm text-muted">No issue data yet.</p> : (
          <div className="mt-3 grid items-center gap-3 sm:grid-cols-[1fr_0.85fr]">
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusData.filter((item) => item.count > 0)} dataKey="count" nameKey="name" innerRadius={58} outerRadius={84} paddingAngle={3}>
                    {statusData.filter((item) => item.count > 0).map((item) => <Cell key={item.name} fill={statusColors[item.name]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-3">
              {statusData.map((item) => (
                <div key={item.name} className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2 text-slate-600"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: statusColors[item.name] }} />{item.name}</span>
                  <span className="font-semibold">{item.count}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
      <section className="rounded-xl border border-line bg-white p-5">
        <div><h2 className="font-semibold">Priority distribution</h2><p className="mt-1 text-xs text-muted">Issue volume by priority</p></div>
        {totalIssues === 0 ? <p className="py-16 text-center text-sm text-muted">No issue data yet.</p> : (
          <div className="mt-5 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={priorityData} margin={{ left: -20, right: 12 }}>
                <CartesianGrid stroke="#eef2f7" vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="count" name="Issues" radius={[5, 5, 0, 0]}>
                  {priorityData.map((item) => <Cell key={item.name} fill={priorityColors[item.name]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
      <section className="rounded-xl border border-line bg-white p-5">
        <div><h2 className="font-semibold">Issue activity</h2><p className="mt-1 text-xs text-muted">Issues created and resolved over the last 14 days</p></div>
        {trends.length === 0 ? <p className="py-16 text-center text-sm text-muted">No issue activity in this period.</p> : (
          <div className="mt-5 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trends} margin={{ left: -20, right: 12 }}>
                <CartesianGrid stroke="#eef2f7" vertical={false} />
                <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Line type="monotone" dataKey="created" name="Created" stroke="#3b82f6" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#16a34a" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
      <section className="rounded-xl border border-line bg-white p-5">
        <div><h2 className="font-semibold">Team workload</h2><p className="mt-1 text-xs text-muted">Assigned issue volume across projects you manage</p></div>
        {workload.length === 0 ? <p className="py-16 text-center text-sm text-muted">No assigned issues in managed projects.</p> : (
          <div className="mt-5 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={workload.slice(0, 6).map((record) => ({ ...record, name: record.user.name }))} margin={{ left: 0, right: 12 }}>
                <CartesianGrid stroke="#eef2f7" vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="totalIssues" name="Assigned issues" fill="#8b5cf6" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
