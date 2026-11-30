import { ArrowLeft, CircleAlert, Clock3, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CallStatusBadge } from '../components/CallStatusBadge';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { getCall, getCallEvents } from '../services/calls';
import { createRealtimeSocket } from '../services/realtime';
import type { CallEvent, CallResponse } from '../types/calls';
import { formatDateTime, formatDuration, shortId } from '../utils/format';

export function CallDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [call, setCall] = useState<CallResponse | null>(null);
  const [events, setEvents] = useState<CallEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const lastRealtimeUpdate = useRef(0);

  const refreshEvents = useCallback(async () => {
    if (!id) return;
    try {
      setEvents(await getCallEvents(id));
    } catch {
      // The primary call details remain useful if event refresh briefly fails.
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;

    let active = true;
    const requestStartedAt = Date.now();
    Promise.all([getCall(id), getCallEvents(id)])
      .then(([callData, eventData]) => {
        if (!active) return;
        if (lastRealtimeUpdate.current < requestStartedAt) setCall(callData);
        setEvents(eventData);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load call details.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, refreshKey]);

  useEffect(() => {
    if (!id) return;
    const socket = createRealtimeSocket();
    socket.on('connect', () => setRealtimeConnected(true));
    socket.on('disconnect', () => setRealtimeConnected(false));
    socket.on('call:updated', (updatedCall) => {
      if (updatedCall.id !== id) return;
      lastRealtimeUpdate.current = Date.now();
      setCall(updatedCall);
      void refreshEvents();
    });
    socket.connect();

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [id, refreshEvents]);

  function refresh(): void {
    setLoading(true);
    setError(null);
    setRefreshKey((current) => current + 1);
  }

  if (!id) return <ErrorState message="Call ID is missing." />;
  if (loading) return <LoadingState label="Loading call details" />;
  if (error || !call) return <ErrorState message={error ?? 'Call not found.'} onRetry={refresh} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <Link to="/calls" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-800">
            <ArrowLeft className="h-4 w-4" />
            Back to calls
          </Link>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Call Details</h1>
          <p className="mt-2 font-mono text-sm text-slate-500">{call.id}</p>
        </div>
        <div className="flex items-center gap-3">
          <ConnectionBadge connected={realtimeConnected} connectedLabel="Live updates" disconnectedLabel="Updates interrupted" />
          <button type="button" onClick={refresh} className="rounded-lg border border-slate-300 bg-white p-2.5 text-slate-600 hover:bg-slate-50" aria-label="Refresh call details">
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <p className="text-sm font-medium text-slate-500">Origin number</p>
            <p className="mt-1 text-2xl font-bold text-slate-950">{call.originNumber}</p>
            <p className="mt-2 text-sm text-slate-600">{call.campaign.name} · {call.product.name}</p>
          </div>
          <CallStatusBadge status={call.status} />
        </div>
        <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2 xl:grid-cols-4">
          <Detail label="Received" value={formatDateTime(call.receivedAt)} />
          <Detail label="Winning agent" value={call.winnerAgent?.name ?? '—'} />
          <Detail label="Offers" value={String(call.offerCount)} />
          <Detail label="External call ID" value={shortId(call.externalCallId)} mono />
          <Detail label="Assignment time" value={formatDuration(call.assignmentTimeMs)} />
          <Detail label="Ringing time" value={formatDuration(call.ringingTimeMs)} />
          <Detail label="Connection time" value={formatDuration(call.connectionTimeMs)} />
          <Detail label="Ended" value={formatDateTime(call.endedAt)} />
        </dl>
        {call.failureReason && (
          <div className="mt-5 flex gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div><p className="font-semibold">Failure reason</p><p className="mt-1">{call.failureReason}</p></div>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-2">
          <Clock3 className="h-5 w-5 text-slate-500" />
          <h2 className="font-bold text-slate-900">Event history</h2>
        </div>
        {events.length === 0 ? (
          <p className="mt-6 rounded-xl bg-slate-50 p-5 text-sm text-slate-500">No lifecycle events are available.</p>
        ) : (
          <ol className="relative mt-6 space-y-6 border-l border-slate-200 pl-6">
            {events.map((event) => (
              <li key={event.id} className="relative">
                <span className="absolute -left-[29px] top-1 h-3 w-3 rounded-full border-2 border-white bg-blue-600 ring-1 ring-blue-200" />
                <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-start">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{event.type.replaceAll('_', ' ')}</p>
                    {event.agentId && <p className="mt-1 font-mono text-xs text-slate-500">Agent {shortId(event.agentId)}</p>}
                    {event.metadata && (
                      <p className="mt-2 break-words rounded-lg bg-slate-50 px-3 py-2 font-mono text-xs text-slate-600">
                        {JSON.stringify(event.metadata)}
                      </p>
                    )}
                  </div>
                  <time className="text-xs text-slate-500">{formatDateTime(event.createdAt)}</time>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function Detail({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className={`mt-1 text-sm font-semibold text-slate-800 ${mono ? 'font-mono' : ''}`}>{value}</dd>
    </div>
  );
}
