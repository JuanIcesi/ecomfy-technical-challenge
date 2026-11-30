import {
  Clock3,
  Database,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  RefreshCw,
  Server,
  UserCheck,
  UserRound,
  UserRoundX,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ErrorState } from '../components/ErrorState';
import { MetricCard } from '../components/MetricCard';
import { SystemStatus } from '../components/SystemStatus';
import { getAgents } from '../services/agents';
import { API_URL } from '../services/api';
import type { useHealth } from '../hooks/useHealth';
import type { Agent } from '../types/agents';

interface LayoutContext {
  health: ReturnType<typeof useHealth>;
}

export function OverviewPage() {
  const { health } = useOutletContext<LayoutContext>();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [agentsError, setAgentsError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    getAgents()
      .then((data) => {
        if (active) setAgents(data);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setAgentsError(
          error instanceof Error ? error.message : 'Unable to load agent metrics.',
        );
      })
      .finally(() => {
        if (active) setAgentsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  const agentMetrics = useMemo(
    () => ({
      total: agents.length,
      available: agents.filter((agent) => agent.status === 'AVAILABLE').length,
      busy: agents.filter((agent) => agent.status === 'BUSY').length,
      offline: agents.filter((agent) => agent.status === 'OFFLINE').length,
    }),
    [agents],
  );

  function retryAgents(): void {
    setAgentsLoading(true);
    setAgentsError(null);
    setRefreshKey((current) => current + 1);
  }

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

      <section aria-labelledby="agent-capacity-heading">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 id="agent-capacity-heading" className="text-base font-bold text-slate-900">
              Agent capacity
            </h2>
            <p className="mt-1 text-sm text-slate-500">Live totals from the agents API.</p>
          </div>
        </div>
        {agentsError ? (
          <ErrorState
            title="Agent metrics unavailable"
            message={agentsError}
            onRetry={retryAgents}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Total Agents"
              value={agentsLoading ? '—' : agentMetrics.total}
              detail={agentsLoading ? 'Loading agents' : 'Configured profiles'}
              icon={Users}
              tone="blue"
            />
            <MetricCard
              label="Available Agents"
              value={agentsLoading ? '—' : agentMetrics.available}
              detail={agentsLoading ? 'Loading agents' : 'Ready for calls'}
              icon={UserCheck}
              tone="green"
            />
            <MetricCard
              label="Busy Agents"
              value={agentsLoading ? '—' : agentMetrics.busy}
              detail={agentsLoading ? 'Loading agents' : 'Currently occupied'}
              icon={UserRound}
              tone="amber"
            />
            <MetricCard
              label="Offline Agents"
              value={agentsLoading ? '—' : agentMetrics.offline}
              detail={agentsLoading ? 'Loading agents' : 'Not receiving calls'}
              icon={UserRoundX}
              tone="slate"
            />
          </div>
        )}
      </section>

      <section aria-labelledby="call-metrics-heading">
        <div className="mb-4">
          <h2 id="call-metrics-heading" className="text-base font-bold text-slate-900">
            Call activity
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Call metrics will appear when distribution endpoints are available.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <MetricCard label="Incoming Calls" value="—" detail="Not available yet" icon={PhoneIncoming} tone="slate" />
          <MetricCard label="Calls Ringing" value="—" detail="Not available yet" icon={PhoneCall} tone="slate" />
          <MetricCard label="Assigned Calls" value="—" detail="Not available yet" icon={UserCheck} tone="slate" />
          <MetricCard label="Unanswered Calls" value="—" detail="Not available yet" icon={PhoneMissed} tone="slate" />
          <MetricCard label="Average Assignment Time" value="—" detail="Not available yet" icon={Clock3} tone="slate" />
        </div>
      </section>

      <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-bold text-slate-900">Live call monitor</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
              Incoming call events and assignment outcomes will be displayed here in a future phase.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
            Not available yet
          </span>
        </div>
      </section>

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
