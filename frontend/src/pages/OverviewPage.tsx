import { Database, RefreshCw, Server } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { SystemStatus } from '../components/SystemStatus';
import { API_URL } from '../services/api';
import type { useHealth } from '../hooks/useHealth';

interface LayoutContext {
  health: ReturnType<typeof useHealth>;
}

export function OverviewPage() {
  const { health } = useOutletContext<LayoutContext>();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-blue-600">Operations dashboard</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
          Overview
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
          Monitor system readiness and the agent capacity available for incoming calls.
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div>
            <p className="text-sm font-semibold text-slate-900">System connection</p>
            <p className="mt-1 text-sm text-slate-500">
              Live health information from the configured backend.
            </p>
          </div>
          <SystemStatus status={health.status} />
        </div>

        <div className="mt-6 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4">
            <Server className="h-5 w-5 text-slate-500" />
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">API URL</p>
              <p className="truncate text-sm font-medium text-slate-800">{API_URL}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4">
            <Database className="h-5 w-5 text-slate-500" />
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Last checked</p>
              <p className="text-sm font-medium text-slate-800">
                {health.lastCheckedAt
                  ? health.lastCheckedAt.toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })
                  : 'Checking now'}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={health.refresh}
          disabled={health.status === 'checking'}
          className="mt-5 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${health.status === 'checking' ? 'animate-spin' : ''}`} />
          Check connection
        </button>
      </section>
    </div>
  );
}
