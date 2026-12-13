import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

const highlights = [
  'Project roles keep ownership clear',
  'Track work from report through review',
  'Keep your team aligned on one board',
];

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-white">
      <header className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-4 sm:px-6 sm:py-5">
        <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight text-ink sm:gap-2.5">
          <img
            src="/logo.png"
            alt="DevTrack logo"
            className="h-9 w-9 rounded-full bg-white object-cover sm:h-10 sm:w-10"
          />
          DevTrack
        </Link>
        <nav className="flex items-center gap-2 sm:gap-3">
          <Link to="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 sm:px-4">
            Sign in
          </Link>
          <Link to="/register" className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 sm:px-4">
            Get started
          </Link>
        </nav>
      </header>
      <section className="relative overflow-hidden border-y border-line bg-canvas">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:py-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white px-3 py-1.5 text-xs font-medium text-blue-700">
              <ShieldCheck size={14} /> Built for focused engineering teams
            </span>
            <h1 className="mt-6 max-w-2xl text-4xl font-semibold leading-tight tracking-tight text-ink sm:text-5xl lg:text-6xl">
              Ship better work.
              <span className="block text-brand">Track every detail.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-muted">
              Bring bugs, feature requests, ownership, and progress into one calm workspace built
              around how software teams work.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700">
                Create your workspace <ArrowRight size={17} />
              </Link>
              <Link to="/login" className="rounded-lg border border-line bg-white px-5 py-3 text-sm font-semibold text-ink hover:bg-slate-50">
                Sign in
              </Link>
            </div>
            <ul className="mt-9 space-y-2.5 text-sm text-slate-600">
              {highlights.map((item) => (
                <li key={item} className="flex items-center gap-2"><Check size={16} className="text-green-600" />{item}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-line bg-white p-4 shadow-xl shadow-slate-200/60 sm:p-6">
            <div className="flex items-center justify-between border-b border-line pb-4">
              <div><p className="text-sm font-semibold">Release readiness</p><p className="mt-1 text-xs text-muted">A clear view of work in flight</p></div>
              <span className="rounded-md bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700">On track</span>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {[
                ['OPEN', 'Prioritize the work'],
                ['IN PROGRESS', 'See current ownership'],
                ['TESTING', 'Review submitted fixes'],
                ['RESOLVED', 'Close the loop'],
              ].map(([label, hint], index) => (
                <div key={label} className="rounded-xl border border-line p-4">
                  <div className={`mb-4 h-1 w-10 rounded-full ${['bg-blue-500', 'bg-violet-500', 'bg-amber-500', 'bg-green-500'][index]}`} />
                  <p className="text-[10px] font-semibold tracking-wider text-slate-400">{label}</p>
                  <p className="mt-2 text-sm font-medium text-ink">{hint}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-600">One shared source of truth</p>
              <p className="mt-2 text-sm text-ink">Clear ownership, deadlines, and status changes — all in context.</p>
            </div>
          </div>
        </div>
      </section>
      <footer className="mx-auto max-w-7xl px-6 py-6 text-xs text-slate-400">DevTrack · Collaborative software issue tracking</footer>
    </main>
  );
}
