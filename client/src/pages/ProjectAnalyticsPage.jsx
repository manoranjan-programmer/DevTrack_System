import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import AnalyticsCharts from '../components/dashboard/AnalyticsCharts.jsx';
import { ErrorState, PageHeader, Spinner } from '../components/common/Primitives.jsx';
import { getApiErrorMessage } from '../services/api.js';
import { getProjectAnalytics } from '../services/analyticsService.js';

export default function ProjectAnalyticsPage() {
  const { projectId } = useParams();
  const query = useQuery({
    queryKey: ['project-analytics', projectId],
    queryFn: () => getProjectAnalytics(projectId),
  });

  if (query.isLoading) return <Spinner label="Loading project analytics" />;
  if (query.isError) return <ErrorState message={getApiErrorMessage(query.error, 'Project analytics are unavailable.')} />;
  const { project, issues, charts } = query.data;

  return (
    <>
      <Link to={`/projects/${projectId}`} className="mb-5 inline-flex items-center gap-2 text-sm text-muted hover:text-brand"><ArrowLeft size={16} /> {project.name}</Link>
      <PageHeader
        eyebrow={`Analytics / ${project.key}`}
        title={`${project.name} analytics`}
        description={`Live issue and workload metrics · ${project.memberCount} project members`}
      />
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Total issues', issues.totalIssues],
          ['Open issues', issues.openIssues],
          ['Overdue issues', issues.overdueIssues],
          ['Completion', `${charts.progress.completionPercentage}%`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-line bg-white p-5">
            <p className="text-sm text-muted">{label}</p>
            <p className="mt-2 text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </section>
      <AnalyticsCharts
        statusData={charts.status}
        priorityData={charts.priority}
        totalIssues={issues.totalIssues}
        trends={charts.trends}
        workload={charts.workload}
      />
      <section className="mt-5 rounded-xl border border-line bg-white p-5">
        <h2 className="font-semibold">Project progress</h2>
        <p className="mt-1 text-sm text-muted">{charts.progress.resolvedIssues} of {charts.progress.totalIssues} issues resolved.</p>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-brand" style={{ width: `${charts.progress.completionPercentage}%` }} />
        </div>
      </section>
    </>
  );
}
