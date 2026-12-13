import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../common/Primitives.jsx';

const projectSchema = z.object({
  name: z.string().trim().min(1, 'Enter a project name').max(100),
  key: z.string().trim().min(2, 'Use at least two characters').max(10).regex(/^[A-Za-z][A-Za-z0-9]*$/, 'Start with a letter; use letters and numbers'),
  description: z.string().max(2000).optional(),
  testingUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || /^https?:\/\/.+/i.test(v), 'Testing URL must start with http:// or https://')
    .optional(),
  startDate: z.string().optional(),
  deadline: z.string().optional(),
});

export default function ProjectForm({ initialValues = {}, onSubmit, onCancel, submitting = false, editing = false }) {
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      name: initialValues.name ?? '',
      key: initialValues.key ?? '',
      description: initialValues.description ?? '',
      testingUrl: initialValues.testingUrl ?? '',
      startDate: initialValues.startDate?.slice(0, 10) ?? '',
      deadline: initialValues.deadline?.slice(0, 10) ?? '',
    },
  });

  function submit(values) {
    onSubmit({
      ...values,
      key: values.key.toUpperCase(),
      startDate: values.startDate ? new Date(`${values.startDate}T00:00:00.000Z`).toISOString() : undefined,
      deadline: values.deadline ? new Date(`${values.deadline}T00:00:00.000Z`).toISOString() : editing ? null : undefined,
    });
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit(submit)} noValidate>
      <div className="grid gap-4 sm:grid-cols-[1fr_150px]">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Project name</span>
          <input className="field-control" placeholder="Mobile app" {...register('name')} />
          {errors.name && <span className="field-error">{errors.name.message}</span>}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Project key</span>
          <input className="field-control uppercase" placeholder="APP" maxLength={10} {...register('key')} />
          {errors.key && <span className="field-error">{errors.key.message}</span>}
        </label>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Description</span>
        <textarea className="field-control min-h-24 resize-y" placeholder="What is this project about?" {...register('description')} />
        {errors.description && <span className="field-error">{errors.description.message}</span>}
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">
          Application testing URL <span className="font-normal text-muted">(optional)</span>
        </span>
        <input
          type="url"
          className="field-control"
          placeholder="https://staging.example.com"
          {...register('testingUrl')}
        />
        {errors.testingUrl && <span className="field-error">{errors.testingUrl.message}</span>}
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Start date</span>
          <input type="date" className="field-control" {...register('startDate')} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Target deadline</span>
          <input type="date" className="field-control" {...register('deadline')} />
        </label>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={submitting}>{submitting ? 'Saving…' : 'Save project'}</Button>
      </div>
    </form>
  );
}
