import {
  BookOpen,
  Code2,
  ExternalLink,
  FileSearch,
  History,
  LayoutDashboard,
  Menu,
  Plus,
  ScanLine,
  ShieldAlert,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useModel } from '../context/ModelContext';
import { API_DOCS_URL } from '../lib/api';
import { cn } from '../lib/utils';
import { Spinner } from './Feedback';

const WORKSPACE_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/analyze', label: 'New analysis', icon: FileSearch, end: false },
  { to: '/history', label: 'History', icon: History, end: false },
];

const REFERENCE_NAV = [{ to: '/about', label: 'About & methodology', icon: BookOpen, end: false }];

interface PageMeta {
  title: string;
  subtitle: string;
}

function getPageMeta(pathname: string): PageMeta {
  if (pathname === '/') {
    return { title: 'Dashboard', subtitle: 'Model health, history summary, and recent activity' };
  }
  if (pathname === '/analyze') {
    return { title: 'New analysis', subtitle: 'Classify a headline and article with the local DistilBERT model' };
  }
  if (pathname === '/history') {
    return { title: 'History', subtitle: 'Search, filter, and revisit stored analyses' };
  }
  if (pathname.startsWith('/analyses/')) {
    return { title: 'Analysis result', subtitle: 'Detailed classification, probabilities, and caveats' };
  }
  if (pathname === '/about') {
    return { title: 'About & methodology', subtitle: 'How the model works and where its limits are' };
  }
  return { title: 'Page not found', subtitle: 'The requested view does not exist' };
}

function TopbarModelStatus() {
  const { model, loading, error, refresh } = useModel();

  if (loading && !model) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500">
        <Spinner className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Checking model</span>
      </span>
    );
  }

  if (model?.available) {
    return (
      <Link
        to="/about"
        title="View model details and methodology"
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
      >
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        <span className="hidden sm:inline">Model ready</span>
        <span className="sm:hidden">Ready</span>
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={refresh}
      title={error || model?.error || 'Model unavailable — click to re-check'}
      className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
    >
      <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">{error ? 'API offline' : 'Model unavailable'}</span>
      <span className="sm:hidden">{error ? 'Offline' : 'Unavailable'}</span>
    </button>
  );
}

function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const location = useLocation();

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm lg:hidden"
        />
      )}
      <aside
        aria-label="Sidebar"
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[276px] max-w-[85vw] flex-col border-r border-slate-200/80 bg-white transition-transform duration-300 ease-out lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center justify-between gap-2 px-5 pb-5 pt-6">
          <Link to="/" onClick={onClose} className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-glow">
              <ScanLine aria-hidden="true" className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-lg font-extrabold leading-tight tracking-tight text-slate-950">
                FakeGuard
              </span>
              <span className="block truncate text-[11px] font-medium text-slate-500">
                Classification workspace
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="btn-ghost -mr-1 px-2 py-2 lg:hidden"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Primary" className="scrollbar-subtle flex-1 space-y-6 overflow-y-auto px-3 py-2">
          <div>
            <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Workspace
            </p>
            <div className="space-y-1">
              {WORKSPACE_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onClose}
                    className={({ isActive }) => {
                      const historyActive =
                        item.to === '/history' && location.pathname.startsWith('/analyses/');
                      const active = isActive || historyActive;
                      return cn(
                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
                        active
                          ? 'bg-indigo-50 text-indigo-700 shadow-soft ring-1 ring-inset ring-indigo-100'
                          : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900',
                      );
                    }}
                  >
                    <Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
                    {item.label}
                  </NavLink>
                );
              })}
            </div>
          </div>

          <div>
            <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Reference
            </p>
            <div className="space-y-1">
              {REFERENCE_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onClose}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
                        isActive
                          ? 'bg-indigo-50 text-indigo-700 shadow-soft ring-1 ring-inset ring-indigo-100'
                          : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900',
                      )
                    }
                  >
                    <Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
                    {item.label}
                  </NavLink>
                );
              })}
              <a
                href={API_DOCS_URL}
                target="_blank"
                rel="noreferrer"
                onClick={onClose}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100/80 hover:text-slate-900"
              >
                <Code2 aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
                API documentation
                <ExternalLink aria-hidden="true" className="ml-auto h-3.5 w-3.5 opacity-60" />
              </a>
            </div>
          </div>
        </nav>

        <div className="p-4">
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/80 p-4">
            <div className="flex items-start gap-2.5">
              <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                  Research use only
                </p>
                <p className="mt-1 text-xs leading-relaxed text-amber-800/90">
                  Classifications are statistical signals — not verified facts. Always review the source.
                </p>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const meta = getPageMeta(location.pathname);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.title = `${meta.title} · FakeGuard`;
  }, [meta.title]);

  useEffect(() => {
    if (!sidebarOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-h-screen flex-col lg:pl-[276px]">
        <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              aria-expanded={sidebarOpen}
              className="btn-ghost -ml-2 px-2 py-2 lg:hidden"
            >
              <Menu aria-hidden="true" className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-slate-900">{meta.title}</p>
              <p className="hidden truncate text-xs text-slate-500 sm:block">{meta.subtitle}</p>
            </div>
            <TopbarModelStatus />
            <Link to="/analyze" className="btn-primary hidden px-3.5 py-2 sm:inline-flex">
              <Plus aria-hidden="true" className="h-4 w-4" />
              New analysis
            </Link>
            <Link
              to="/analyze"
              aria-label="New analysis"
              className="btn-primary px-2.5 py-2 sm:hidden"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
        </header>

        <main className="flex-1">
          <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            {children}
          </div>
        </main>

        <footer className="border-t border-slate-200/70 bg-white/50 px-4 py-5 text-xs text-slate-500 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-[1440px] flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-medium">FakeGuard v1.0 · Local DistilBERT inference</p>
            <p>Machine-learning classification, not a fact-check verdict.</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
