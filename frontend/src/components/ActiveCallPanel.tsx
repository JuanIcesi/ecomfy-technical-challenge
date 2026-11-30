import { PhoneOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CallResponse } from '../types/calls';
import { formatElapsed, shortId } from '../utils/format';
import { CallStatusBadge } from './CallStatusBadge';

interface ActiveCallPanelProps {
  call: CallResponse;
  ending: boolean;
  onEnd: () => void;
}

export function ActiveCallPanel({ call, ending, onEnd }: ActiveCallPanelProps) {
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!call.connectedAt) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [call.connectedAt]);

  return (
    <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 shadow-sm sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">
            Active call
          </p>
          <h2 className="mt-1 text-xl font-bold text-slate-950">{call.originNumber}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {call.campaign.name} · {call.product.name}
          </p>
        </div>
        <CallStatusBadge status={call.status} />
      </div>
      <dl className="mt-5 grid gap-4 rounded-xl bg-white p-4 sm:grid-cols-3">
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Call ID</dt>
          <dd className="mt-1 font-mono text-sm text-slate-800">{shortId(call.id)}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Phone state</dt>
          <dd className="mt-1 text-sm font-semibold text-slate-800">
            {call.connectedAt ? 'Connected' : 'Assigned'}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Duration</dt>
          <dd className="mt-1 text-sm font-semibold text-slate-800">
            {formatElapsed(
              call.connectedAt,
              now || (call.connectedAt ? new Date(call.connectedAt).getTime() : 0),
            )}
          </dd>
        </div>
      </dl>
      <button
        type="button"
        onClick={onEnd}
        disabled={ending}
        className="mt-5 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
      >
        <PhoneOff className="h-4 w-4" />
        {ending ? 'Ending call' : 'End Call'}
      </button>
    </section>
  );
}
