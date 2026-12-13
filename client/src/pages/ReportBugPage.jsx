import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bug } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Button, EmptyState, PageHeader } from '../components/common/Primitives.jsx';
import { useToast } from '../components/common/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { getApiErrorMessage } from '../services/api.js';
import { createIssue, getIssues } from '../services/issueService.js';
import { getProjectRole } from '../utils/format.js';

const bugReportSchema = z.object({
  projectId: z.string().min(1, 'Select a project'),
  title: z.string().trim().min(1, 'Enter a bug title').max(160),
  description: z.string().trim().min(1, 'Provide a detailed bug description').max(10000),
  affectedModule: z.string().trim().min(1, 'Specify the affected module').max(160),
  severity: z.enum(['Blocker', 'Critical', 'Major', 'Minor', 'Trivial']),
  reproductionSteps: z.string().trim().min(1, 'Provide steps to reproduce').max(10000),
  expectedBehavior: z.string().trim().min(1, 'Specify expected result').max(5000),
  actualBehavior: z.string().trim().min(1, 'Specify actual result').max(5000),
  reproducibility: z.enum(['Always', 'Sometimes', 'Rarely']),
  relatedTask: z.string().optional(),
  suggestedPriority: z.enum(['', 'Critical', 'High', 'Medium', 'Low']).optional(),
  environment: z.string().trim().max(300).optional(),
  appVersion: z.string().trim().max(80).optional(),
  preconditions: z.string().trim().max(3000).optional(),
});

export default function ReportBugPage() {
  const { user } = useAuth();
  const { projects, selectedProjectId } = useWorkspace();
  const { notify } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const testerProjects = projects.filter((p) => getProjectRole(p, user?.id) === 'tester');
  const queryProjectId = searchParams.get('projectId') || selectedProjectId;
  const initialProjectId =
    testerProjects.find((p) => String(p._id) === String(queryProjectId))?._id ||
    testerProjects[0]?._id ||
    '';
  const initialRelatedTask = searchParams.get('relatedTask') || '';
  const initialTestCaseId = searchParams.get('testCaseId') || '';
  const initialExpected = searchParams.get('expected') || '';
  const initialActual = searchParams.get('actual') || '';

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(bugReportSchema),
    defaultValues: {
      projectId: initialProjectId,
      title: initialTestCaseId ? `Failed test ${initialTestCaseId}: ` : '',
      description: '',
      affectedModule: '',
      severity: 'Major',
      reproductionSteps: '',
      expectedBehavior: initialExpected,
      actualBehavior: initialActual,
      reproducibility: 'Always',
      relatedTask: initialRelatedTask,
      suggestedPriority: '',
      environment: '',
      appVersion: '',
      preconditions: initialTestCaseId ? `Triggered from failed test case ${initialTestCaseId}` : '',
    },
  });

  const activeProjectId = watch('projectId');

  useEffect(() => {
    if (!activeProjectId && initialProjectId) {
      setValue('projectId', initialProjectId);
    }
  }, [activeProjectId, initialProjectId, setValue]);

  const tasksQuery = useQuery({
    queryKey: ['project-tasks-for-bug', activeProjectId],
    queryFn: () => getIssues({ projectId: activeProjectId, limit: 50 }),
    enabled: Boolean(activeProjectId),
  });

  const relatedTasks = (tasksQuery.data?.data ?? []).filter((item) => item.type !== 'Bug');

  const createMutation = useMutation({
    mutationFn: createIssue,
    onSuccess: async (issue) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['issues'] }),
        queryClient.invalidateQueries({ queryKey: ['testing-queue'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['project-analytics'] }),
      ]);
      notify(`Bug ${issue.issueId} reported.`);
      navigate(`/issues/${issue._id}`);
    },
    onError: (error) => notify(getApiErrorMessage(error, 'Could not report bug.'), 'error'),
  });

  if (testerProjects.length === 0) {
    return (
      <>
        <PageHeader
          eyebrow="Quality Assurance"
          title="Report Bug"
          description="Submit structured, text-based defect reports for projects where you are a Tester."
        />
        <EmptyState
          title="No tester projects available"
          description="You must be assigned the Tester role in at least one project to report bugs."
        />
      </>
    );
  }

  function onSubmit(values) {
    createMutation.mutate({
      projectId: values.projectId,
      type: 'Bug',
      title: values.title,
      description: values.description,
      affectedModule: values.affectedModule,
      severity: values.severity,
      reproductionSteps: values.reproductionSteps,
      expectedBehavior: values.expectedBehavior,
      actualBehavior: values.actualBehavior,
      reproducibility: values.reproducibility,
      relatedTask: values.relatedTask || null,
      suggestedPriority: values.suggestedPriority || null,
      environment: values.environment || '',
      appVersion: values.appVersion || '',
      preconditions: values.preconditions || '',
    });
  }

  return (
    <>
      <PageHeader
        eyebrow="Quality Assurance"
        title="Report Bug"
        description="Provide structured defect details. Unique bug ID, reporter, timestamp, and Open status are set automatically."
      />

      <form
        className="max-w-4xl space-y-6 rounded-xl border border-line bg-white p-6"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Project *</span>
            <select className="field-control" {...register('projectId')}>
              <option value="">Select a project</option>
              {testerProjects.map((project) => (
                <option key={project._id} value={project._id}>
                  {project.name} ({project.key})
                </option>
              ))}
            </select>
            {errors.projectId && <span className="field-error">{errors.projectId.message}</span>}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Affected module *</span>
            <input
              className="field-control"
              placeholder="e.g. Authentication, Checkout, Kanban Board"
              {...register('affectedModule')}
            />
            {errors.affectedModule && (
              <span className="field-error">{errors.affectedModule.message}</span>
            )}
          </label>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Bug title *</span>
          <input
            className="field-control"
            placeholder="Concise summary of the defect"
            {...register('title')}
          />
          {errors.title && <span className="field-error">{errors.title.message}</span>}
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Detailed bug description *</span>
          <textarea
            className="field-control min-h-24 resize-y"
            placeholder="Describe the defect in detail and its impact on functionality."
            {...register('description')}
          />
          {errors.description && <span className="field-error">{errors.description.message}</span>}
        </label>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Severity *</span>
            <select className="field-control" {...register('severity')}>
              {['Blocker', 'Critical', 'Major', 'Minor', 'Trivial'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {errors.severity && <span className="field-error">{errors.severity.message}</span>}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Reproducibility *</span>
            <select className="field-control" {...register('reproducibility')}>
              {['Always', 'Sometimes', 'Rarely'].map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            {errors.reproducibility && (
              <span className="field-error">{errors.reproducibility.message}</span>
            )}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">
              Suggested priority <span className="font-normal text-muted">(optional)</span>
            </span>
            <select className="field-control" {...register('suggestedPriority')}>
              <option value="">No suggestion</option>
              {['Critical', 'High', 'Medium', 'Low'].map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Steps to reproduce *</span>
          <textarea
            className="field-control min-h-24 resize-y"
            placeholder={'1. Navigate to ...\n2. Enter ...\n3. Click ...'}
            {...register('reproductionSteps')}
          />
          {errors.reproductionSteps && (
            <span className="field-error">{errors.reproductionSteps.message}</span>
          )}
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Expected result *</span>
            <textarea
              className="field-control min-h-20 resize-y"
              placeholder="What should happen"
              {...register('expectedBehavior')}
            />
            {errors.expectedBehavior && (
              <span className="field-error">{errors.expectedBehavior.message}</span>
            )}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Actual result *</span>
            <textarea
              className="field-control min-h-20 resize-y"
              placeholder="What actually happened"
              {...register('actualBehavior')}
            />
            {errors.actualBehavior && (
              <span className="field-error">{errors.actualBehavior.message}</span>
            )}
          </label>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <h2 className="mb-3 text-sm font-semibold text-ink">
            Additional context <span className="font-normal text-muted">(optional)</span>
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Related development task
              </span>
              <select className="field-control" {...register('relatedTask')}>
                <option value="">None</option>
                {relatedTasks.map((task) => (
                  <option key={task._id} value={task._id}>
                    {task.issueId} · {task.title}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Testing environment (Browser / OS / Device)
              </span>
              <input
                className="field-control"
                placeholder="e.g. Chrome 131 / Windows 11 / Desktop"
                {...register('environment')}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                Application version
              </span>
              <input
                className="field-control"
                placeholder="e.g. v1.4.0"
                {...register('appVersion')}
              />
            </label>
          </div>

          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-medium text-slate-600">Preconditions</span>
            <input
              className="field-control"
              placeholder="e.g. User is logged in with an active project"
              {...register('preconditions')}
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="secondary" onClick={() => navigate(-1)}>
            Cancel
          </Button>
          <Button type="submit" disabled={createMutation.isPending}>
            <Bug size={16} /> {createMutation.isPending ? 'Submitting…' : 'Submit Bug Report'}
          </Button>
        </div>
      </form>
    </>
  );
}
