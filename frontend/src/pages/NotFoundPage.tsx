import { ArrowLeft, FileSearch, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center animate-fade-up">
      <div className="card w-full max-w-lg p-8 text-center sm:p-10">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <FileSearch aria-hidden="true" className="h-6 w-6" />
        </span>
        <p className="eyebrow mt-5">Error 404</p>
        <h1 className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-slate-950">
          Page not found
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-slate-600">
          The page you requested does not exist in this workspace. Head back to the dashboard or
          start a new analysis instead.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Link to="/" className="btn-secondary">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Back to dashboard
          </Link>
          <Link to="/analyze" className="btn-primary">
            <Plus aria-hidden="true" className="h-4 w-4" />
            New analysis
          </Link>
        </div>
      </div>
    </div>
  );
}
