import {
  Ban,
  CheckCircle2,
  Clock3,
  Database,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  RefreshCw,
  Server,
  Timer,
  UserCheck,
  UserRound,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { CallStatusBadge } from '../components/CallStatusBadge';
import { ErrorState } from '../components/ErrorState';
import { MetricCard } from '../components/MetricCard';
import { SystemStatus } from '../components/SystemStatus';
import type { useHealth } from '../hooks/useHealth';
import { API_URL } from '../services/api';
import { getCalls } from '../services/calls';
import { getOverviewMetrics } from '../services/metrics';
import { createRealtimeSocket } from '../services/realtime';
import type { CallResponse, OverviewMetrics } from '../types/calls';
import { formatDateTime, formatDuration, shortId } from '../utils/format';

interface LayoutContext {
  health: ReturnType<typeof useHealth>;
}

export function OverviewPage() {
  const { health } = useOutletContext<LayoutContext>();
  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
  const [recentCalls, setRecentCalls] = useState<CallResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshTimeout = useRef<number | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const [metricData, callData] = await Promise.all([
        getOverviewMetrics(),
        getCalls(),
      ]);
      setMetrics(metricData);
      setRecentCalls(
        [...callData]
          .sort(
            (left, right) =>
              new Date(right.receivedAt).getTime() - new Date(left.receivedAt).getTime(),
          )
          .slice(0, 5),
      );
      setError(null);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Unable to load dashboard metrics.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [loadDashboard, refreshKey]);

  useEffect(() => {
    const socket = createRealtimeSocket();
    const scheduleRefresh = () => {
      if (refreshTimeout.current !== null) window.clearTimeout(refreshTimeout.current);
      refreshTimeout.current = window.setTimeout(() => {
        void loadDashboard();
      }, 250);
    };

    socket.on('metrics:updated', scheduleRefresh);
    socket.on('agent:updated', scheduleRefresh);
    socket.on('call:updated', (updatedCall) => {
      setRecentCalls((current) => {
        const next = current.some((call) => call.id === updatedCall.id)
          ? current.map((call) => (call.id === updatedCall.id ? updatedCall : call))
          : [updatedCall, ...current];
        return [...next]
          .sort(
            (left, right) =>
              new Date(right.receivedAt).getTime() - new Date(left.receivedAt).getTime(),
          )
          .slice(0, 5);
      });
      scheduleRefresh();
    });
    socket.connect();

    return () => {
      if (refreshTimeout.current !== null) window.clearTimeout(refreshTimeout.current);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [loadDashboard]);

  function refresh(): void {
    setLoading(true);
    setError(null);
    setRefreshKey((current) => current + 1);
  }

  const metricValue = (value: number | null | undefined): number | string =>
    loading || value === undefined ? '—' : value ?? '—';

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <p className="text-sm font-semibold text-blue-600">Operations dashboard</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Overview</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            Monitor real call distribution metrics and connected agent capacity.
          </p>
        </div>
        <button type="button" onClick={refresh} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh dashboard
        </button>
      </div>

      {error && <ErrorState title="Operational metrics unavailable" message={error} onRetry={refresh} />}

      <section aria-labelledby="primary-metrics-heading">
        <div className="mb-4"><h2 id="primary-metrics-heading" className="font-bold text-slate-900">Live operations</h2><p className="mt-1 text-sm text-slate-500">Values are calculated by the backend.</p></div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Incoming Calls" value={metricValue(metrics?.incomingCalls)} icon={PhoneIncoming} tone="blue" />
          <MetricCard label="Calls Ringing" value={metricValue(metrics?.ringingCalls)} icon={PhoneCall} tone="amber" />
          <MetricCard label="Assigned Calls" value={metricValue(metrics?.assignedCalls)} icon={UserCheck} tone="green" />
          <MetricCard label="Unanswered Calls" value={metricValue(metrics?.unansweredCalls)} icon={PhoneMissed} tone="amber" />
          <MetricCard label="Available Agents" value={metricValue(metrics?.availableAgents)} detail="Available and connected" icon={UserCheck} tone="green" />
          <MetricCard label="Busy Agents" value={metricValue(metrics?.busyAgents)} icon={UserRound} tone="amber" />
          <MetricCard label="Average Assignment Time" value={loading ? '—' : formatDuration(metrics?.averageAssignmentTimeMs ?? null)} icon={Clock3} tone="blue" />
        </div>
      </section>

      <section aria-labelledby="secondary-metrics-heading">
        <h2 id="secondary-metrics-heading" className="mb-4 font-bold text-slate-900">Lifecycle outcomes</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <MetricCard label="Completed Calls" value={metricValue(metrics?.completedCalls)} icon={CheckCircle2} tone="green" />
          <MetricCard label="Canceled Calls" value={metricValue(metrics?.canceledCalls)} icon={Ban} tone="slate" />
          <MetricCard label="Failed Calls" value={metricValue(metrics?.failedCalls)} icon={XCircle} tone="slate" />
          <MetricCard label="Average Ringing Time" value={loading ? '—' : formatDuration(metrics?.averageRingingTimeMs ?? null)} icon={Timer} tone="amber" />
          <MetricCard label="Average Connection Time" value={loading ? '—' : formatDuration(metrics?.averageConnectionTimeMs ?? null)} icon={Clock3} tone="blue" />
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div><h2 className="font-bold text-slate-900">Recent calls</h2><p className="mt-1 text-sm text-slate-500">Most recently received calls.</p></div>
          <Link to="/calls" className="text-sm font-semibold text-blue-700 hover:text-blue-800">View all calls</Link>
        </div>
        {recentCalls.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No calls have been received yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead><tr className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500"><th className="px-5 py-3">Call</th><th className="px-5 py-3">Origin</th><th className="px-5 py-3">Campaign</th><th className="px-5 py-3">Received</th><th className="px-5 py-3">Status</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {recentCalls.map((call) => (
                  <tr key={call.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5"><Link to={`/calls/${call.id}`} className="font-mono text-xs font-semibold text-blue-700 hover:text-blue-800">{shortId(call.id)}</Link></td>
                    <td className="px-5 py-3.5 text-sm font-medium text-slate-900">{call.originNumber}</td>
                    <td className="px-5 py-3.5 text-sm text-slate-600">{call.campaign.name}</td>
                    <td className="px-5 py-3.5 text-sm text-slate-600">{formatDateTime(call.receivedAt)}</td>
                    <td className="px-5 py-3.5"><CallStatusBadge status={call.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div><p className="text-sm font-semibold text-slate-900">System connection</p><p className="mt-1 text-sm text-slate-500">Live health information from the configured backend.</p></div>
          <SystemStatus status={health.status} />
        </div>
        <div className="mt-6 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4"><Server className="h-5 w-5 text-slate-500" /><div className="min-w-0"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">API URL</p><p className="truncate text-sm font-medium text-slate-800">{API_URL}</p></div></div>
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4"><Database className="h-5 w-5 text-slate-500" /><div><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Last checked</p><p className="text-sm font-medium text-slate-800">{health.lastCheckedAt ? health.lastCheckedAt.toLocaleTimeString() : 'Checking now'}</p></div></div>
        </div>
      </section>
    </div>
  );
}
