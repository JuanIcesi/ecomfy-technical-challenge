import { ChevronDown, RefreshCw, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CallTable } from '../components/CallTable';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { getCalls } from '../services/calls';
import { createRealtimeSocket } from '../services/realtime';
import type { CallResponse, CallStatus } from '../types/calls';

const callStatuses: CallStatus[] = [
  'RECEIVED',
  'RINGING',
  'ASSIGNED',
  'CONNECTED',
  'COMPLETED',
  'NO_ANSWER',
  'CANCELED',
  'FAILED',
];

export function CallsPage() {
  const [calls, setCalls] = useState<CallResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<CallStatus | ''>('');
  const [campaignFilter, setCampaignFilter] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    getCalls()
      .then((data) => {
        if (active) setCalls(data);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load calls.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    const socket = createRealtimeSocket();
    socket.on('connect', () => setRealtimeConnected(true));
    socket.on('disconnect', () => setRealtimeConnected(false));
    socket.on('call:updated', (updatedCall) => {
      setCalls((current) => {
        const exists = current.some((call) => call.id === updatedCall.id);
        const next = exists
          ? current.map((call) => (call.id === updatedCall.id ? updatedCall : call))
          : [updatedCall, ...current];
        return [...next].sort(
          (left, right) =>
            new Date(right.receivedAt).getTime() - new Date(left.receivedAt).getTime(),
        );
      });
    });
    socket.connect();

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);

  const campaigns = useMemo(
    () => Array.from(new Map(calls.map((call) => [call.campaign.id, call.campaign])).values()),
    [calls],
  );
  const products = useMemo(
    () => Array.from(new Map(calls.map((call) => [call.product.id, call.product])).values()),
    [calls],
  );
  const filteredCalls = useMemo(() => {
    const query = search.trim().toLowerCase();
    return calls.filter((call) => {
      const matchesSearch =
        !query ||
        call.id.toLowerCase().includes(query) ||
        call.originNumber.toLowerCase().includes(query) ||
        call.winnerAgent?.name.toLowerCase().includes(query);
      return (
        matchesSearch &&
        (!statusFilter || call.status === statusFilter) &&
        (!campaignFilter || call.campaign.id === campaignFilter) &&
        (!productFilter || call.product.id === productFilter)
      );
    });
  }, [calls, campaignFilter, productFilter, search, statusFilter]);

  const hasActiveFilters = Boolean(search || statusFilter || campaignFilter || productFilter);

  function refresh(): void {
    setLoading(true);
    setError(null);
    setRefreshKey((current) => current + 1);
  }

  if (loading) return <LoadingState label="Loading calls" />;
  if (error) return <ErrorState message={error} onRetry={refresh} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <p className="text-sm font-semibold text-blue-600">Real-time monitoring</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Calls</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            Monitor call distribution, assignments, and lifecycle timing from the backend.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ConnectionBadge connected={realtimeConnected} connectedLabel="Live updates" disconnectedLabel="Updates interrupted" />
          <button
            type="button"
            onClick={refresh}
            className="rounded-lg border border-slate-300 bg-white p-2.5 text-slate-600 hover:bg-slate-50"
            aria-label="Refresh calls"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 p-4 sm:p-5">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="relative">
              <label htmlFor="call-search" className="sr-only">Search calls</label>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="call-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Call ID, number, or agent"
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm shadow-sm"
              />
            </div>
            <FilterSelect label="Status" value={statusFilter} onChange={(value) => setStatusFilter(value as CallStatus | '')} options={callStatuses.map((status) => ({ value: status, label: status.replace('_', ' ') }))} />
            <FilterSelect label="Campaign" value={campaignFilter} onChange={setCampaignFilter} options={campaigns.map((campaign) => ({ value: campaign.id, label: campaign.name }))} />
            <FilterSelect label="Product" value={productFilter} onChange={setProductFilter} options={products.map((product) => ({ value: product.id, label: product.name }))} />
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 text-xs text-slate-500">
            <span>Showing {filteredCalls.length} of {calls.length} calls</span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('');
                  setCampaignFilter('');
                  setProductFilter('');
                }}
                className="font-semibold text-blue-700 hover:text-blue-800"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
        <CallTable calls={filteredCalls} hasActiveFilters={hasActiveFilters} />
      </section>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative">
      <label htmlFor={`calls-${label}`} className="sr-only">Filter by {label.toLowerCase()}</label>
      <select
        id={`calls-${label}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full appearance-none rounded-lg border border-slate-300 bg-white py-2.5 pl-3 pr-9 text-sm shadow-sm"
      >
        <option value="">All {label.toLowerCase()}s</option>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
    </div>
  );
}
