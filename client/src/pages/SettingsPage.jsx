import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, PageHeader } from '../components/common/Primitives.jsx';
import { useToast } from '../components/common/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getApiErrorMessage } from '../services/api.js';

const profileSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(80),
  email: z.string().trim().email('Enter a valid email address').max(254),
});

export default function SettingsPage() {
  const { user, saveProfile } = useAuth();
  const { notify } = useToast();
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(profileSchema),
    values: { name: user?.name ?? '', email: user?.email ?? '' },
  });

  async function onSubmit(values) {
    setError('');
    try {
      await saveProfile(values);
      notify('Profile updated.');
    } catch (requestError) {
      const message = getApiErrorMessage(requestError, 'Could not update your profile.');
      setError(message);
      notify(message, 'error');
    }
  }

  return (
    <>
      <PageHeader eyebrow="Account" title="Profile settings" description="Update the profile details shown to your project teams." />
      <section className="max-w-2xl rounded-xl border border-line bg-white p-5 sm:p-7">
        <h2 className="font-semibold">Your profile</h2>
        <p className="mt-1 text-sm text-muted">Email changes affect the address used to sign in.</p>
        <form className="mt-6 space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Name</span>
            <input autoComplete="name" className="field-control" {...register('name')} />
            {errors.name && <span className="field-error">{errors.name.message}</span>}
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Email address</span>
            <input type="email" autoComplete="email" className="field-control" {...register('email')} />
            {errors.email && <span className="field-error">{errors.email.message}</span>}
          </label>
          <div className="flex justify-end"><Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : 'Save profile'}</Button></div>
        </form>
      </section>
    </>
  );
}
