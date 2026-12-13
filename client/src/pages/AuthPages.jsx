import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../context/AuthContext.jsx';
import { getApiErrorMessage } from '../services/api.js';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(80),
  email: z.string().trim().email('Enter a valid email address').max(254),
  password: z.string().min(8, 'Use at least 8 characters').max(72),
});

function AuthLayout({ title, description, children, footnote }) {
  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[1fr_0.9fr]">
      <section className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-md">
          <Link to="/" className="mb-12 inline-flex items-center gap-2.5 text-sm font-semibold text-ink">
            <img
              src="/logo.png"
              alt="DevTrack logo"
              className="h-10 w-10 rounded-full bg-white object-cover"
            />
            DevTrack
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight text-ink">{title}</h1>
          <p className="mt-2 text-sm text-muted">{description}</p>
          <div className="mt-8">{children}</div>
          {footnote}
        </div>
      </section>
      <aside className="hidden flex-col justify-between bg-slate-950 p-12 text-white lg:flex">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-white/80"><ArrowLeft size={16} /> DevTrack</Link>
        <div className="max-w-lg">
          <p className="text-sm font-medium text-blue-300">A better way to move work forward</p>
          <h2 className="mt-4 text-4xl font-semibold leading-tight tracking-tight">Keep the team in sync, from first report to final fix.</h2>
          <p className="mt-5 leading-7 text-slate-300">Clear ownership and a visible workflow help teams spend less time chasing updates and more time building.</p>
        </div>
        <p className="text-xs text-slate-500">Collaborative issue tracking for software teams</p>
      </aside>
    </main>
  );
}

function Field({ label, type = 'text', registration, error, autoComplete }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      <input
        type={type}
        autoComplete={autoComplete}
        className="h-11 w-full rounded-lg border border-line px-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        {...registration}
      />
      {error && <span className="mt-1 block text-xs text-red-600">{error.message}</span>}
    </label>
  );
}

export function LoginPage() {
  const { user, isLoading, signIn } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  if (!isLoading && user) return <Navigate to="/dashboard" replace />;

  async function onSubmit(values) {
    setServerError('');
    try {
      await signIn(values);
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setServerError(getApiErrorMessage(error, 'Could not sign in.'));
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      description="Sign in to pick up where your team left off."
      footnote={<p className="mt-7 text-sm text-muted">New to DevTrack? <Link to="/register" className="font-semibold text-brand hover:underline">Create an account</Link></p>}
    >
      <form className="space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
        {serverError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{serverError}</p>}
        <Field label="Email address" type="email" autoComplete="email" registration={register('email')} error={errors.email} />
        <Field label="Password" type="password" autoComplete="current-password" registration={register('password')} error={errors.password} />
        <button disabled={isSubmitting} className="h-11 w-full rounded-lg bg-brand text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { user, isLoading, signUp } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' },
  });
  if (!isLoading && user) return <Navigate to="/dashboard" replace />;

  async function onSubmit(values) {
    setServerError('');
    try {
      await signUp(values);
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setServerError(getApiErrorMessage(error, 'Could not create your account.'));
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      description="Start a clearer workflow for your team."
      footnote={<p className="mt-7 text-sm text-muted">Already have an account? <Link to="/login" className="font-semibold text-brand hover:underline">Sign in</Link></p>}
    >
      <form className="space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
        {serverError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{serverError}</p>}
        <Field label="Full name" autoComplete="name" registration={register('name')} error={errors.name} />
        <Field label="Email address" type="email" autoComplete="email" registration={register('email')} error={errors.email} />
        <Field label="Password" type="password" autoComplete="new-password" registration={register('password')} error={errors.password} />
        <p className="-mt-2 text-xs text-muted">At least 8 characters. Your account starts without administrative privileges.</p>
        <button disabled={isSubmitting} className="h-11 w-full rounded-lg bg-brand text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthLayout>
  );
}
