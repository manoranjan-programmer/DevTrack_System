import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, Modal } from '../common/Primitives.jsx';

export default function ResolutionNoteDialog({
  mode = 'resolution',
  initialValue = '',
  projectTestingUrl = '',
  initialPrUrl = '',
  onSubmit,
  onCancel,
  submitting = false,
}) {
  const isFeedback = mode === 'feedback' || mode === 'reopen';

  if (isFeedback) {
    return (
      <FeedbackDialog
        mode={mode}
        initialValue={initialValue}
        onSubmit={onSubmit}
        onCancel={onCancel}
        submitting={submitting}
      />
    );
  }

  return (
    <SubmissionDialog
      initialValue={initialValue}
      projectTestingUrl={projectTestingUrl}
      initialPrUrl={initialPrUrl}
      onSubmit={onSubmit}
      onCancel={onCancel}
      submitting={submitting}
    />
  );
}

function FeedbackDialog({ mode, initialValue, onSubmit, onCancel, submitting }) {
  const schema = z.object({
    note: z.string().trim().min(1, 'Explain why the issue is being reopened or rejected').max(5000),
  });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { note: initialValue },
  });

  return (
    <Modal
      title={mode === 'reopen' ? 'Reopen issue' : 'Reject fix & reopen issue'}
      onClose={onCancel}
    >
      <form
        className="space-y-4"
        onSubmit={handleSubmit((values) => onSubmit({ testingFeedback: values.note }))}
        noValidate
      >
        <p className="text-sm leading-6 text-muted">
          {mode === 'reopen'
            ? 'Provide a clear reason so the assigned developer knows what still needs work.'
            : 'Describe the failed checks or defects found during testing.'}
        </p>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Testing feedback / reason *</span>
          <textarea autoFocus className="field-control min-h-28 resize-y" {...register('note')} />
          {errors.note && <span className="field-error">{errors.note.message}</span>}
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Submitting…' : mode === 'reopen' ? 'Reopen issue' : 'Reject & reopen'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

const submissionSchema = z.object({
  resolutionNotes: z
    .string()
    .trim()
    .min(1, 'Provide an implementation summary or resolution notes')
    .max(5000),
  testingInstructions: z
    .string()
    .trim()
    .min(1, 'Provide testing instructions for the QA tester')
    .max(5000),
  prUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || /^https?:\/\/.+/i.test(v), 'Must start with http:// or https://')
    .optional(),
  testingAppUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || /^https?:\/\/.+/i.test(v), 'Must start with http:// or https://')
    .optional(),
  completionConfirmed: z.literal(true, {
    errorMap: () => ({ message: 'Confirm that development work is complete before submitting' }),
  }),
});

function SubmissionDialog({
  initialValue,
  projectTestingUrl,
  initialPrUrl,
  onSubmit,
  onCancel,
  submitting,
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(submissionSchema),
    defaultValues: {
      resolutionNotes: initialValue,
      testingInstructions: '',
      prUrl: initialPrUrl,
      testingAppUrl: projectTestingUrl,
      completionConfirmed: false,
    },
  });

  return (
    <Modal title="Submit for Testing" onClose={onCancel}>
      <form
        className="space-y-4"
        onSubmit={handleSubmit((values) =>
          onSubmit({
            resolutionNotes: values.resolutionNotes,
            testingInstructions: values.testingInstructions,
            prUrl: values.prUrl || '',
            testingAppUrl: values.testingAppUrl || '',
            completionConfirmed: values.completionConfirmed,
          }),
        )}
        noValidate
      >
        <p className="text-sm leading-6 text-muted">
          Submit your completed work for QA verification. Manager and assigned tester will be notified automatically.
        </p>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">
            Implementation summary / resolution notes *
          </span>
          <textarea
            autoFocus
            className="field-control min-h-24 resize-y"
            placeholder="Summarize what was built or fixed..."
            {...register('resolutionNotes')}
          />
          {errors.resolutionNotes && (
            <span className="field-error">{errors.resolutionNotes.message}</span>
          )}
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Testing instructions *</span>
          <textarea
            className="field-control min-h-20 resize-y"
            placeholder="Describe how the tester should verify this feature or bug fix..."
            {...register('testingInstructions')}
          />
          {errors.testingInstructions && (
            <span className="field-error">{errors.testingInstructions.message}</span>
          )}
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">
              GitHub commit / PR URL <span className="font-normal text-muted">(optional)</span>
            </span>
            <input
              type="url"
              className="field-control"
              placeholder="https://github.com/org/repo/pull/15"
              {...register('prUrl')}
            />
            {errors.prUrl && <span className="field-error">{errors.prUrl.message}</span>}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">
              Application testing URL{' '}
              <span className="font-normal text-muted">
                {projectTestingUrl ? '(project default loaded)' : '(optional)'}
              </span>
            </span>
            <input
              type="url"
              className="field-control"
              placeholder="https://staging.example.com"
              {...register('testingAppUrl')}
            />
            {errors.testingAppUrl && (
              <span className="field-error">{errors.testingAppUrl.message}</span>
            )}
          </label>
        </div>

        <label className="flex items-start gap-2.5 rounded-lg border border-line bg-slate-50 p-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand"
            {...register('completionConfirmed')}
          />
          <span className="text-slate-700">
            I confirm this implementation or bug fix is complete and ready for QA testing. *
          </span>
        </label>
        {errors.completionConfirmed && (
          <span className="field-error">{errors.completionConfirmed.message}</span>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Submitting…' : 'Submit for Testing'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
