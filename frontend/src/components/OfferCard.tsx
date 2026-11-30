import { PhoneIncoming, Timer } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CallOffer } from '../types/calls';
import { shortId } from '../utils/format';

interface OfferCardProps {
  offer: CallOffer;
  processing: boolean;
  onAccept: () => void;
  onReject: () => void;
}

function getSecondsRemaining(expiresAt: string | null): number {
  if (!expiresAt) return 0;
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000));
}

export function OfferCard({
  offer,
  processing,
  onAccept,
  onReject,
}: OfferCardProps) {
  const [secondsRemaining, setSecondsRemaining] = useState(0);

  useEffect(() => {
    const initialTimeout = window.setTimeout(() => {
      setSecondsRemaining(getSecondsRemaining(offer.call.expiresAt));
    }, 0);
    const interval = window.setInterval(() => {
      setSecondsRemaining(getSecondsRemaining(offer.call.expiresAt));
    }, 1000);
    return () => {
      window.clearTimeout(initialTimeout);
      window.clearInterval(interval);
    };
  }, [offer.call.expiresAt]);

  return (
    <article className="rounded-2xl border-2 border-blue-200 bg-blue-50/70 p-5 shadow-sm">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-600 text-white">
            <PhoneIncoming className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
              Incoming call
            </p>
            <h3 className="mt-1 text-lg font-bold text-slate-950">
              {offer.call.originNumber}
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              {offer.call.campaign.name} · {offer.call.product.name}
            </p>
            <p className="mt-2 font-mono text-xs text-slate-500">
              Call {shortId(offer.call.id)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-700 ring-1 ring-blue-200">
          <Timer className="h-4 w-4 text-blue-600" />
          {secondsRemaining}s remaining
        </div>
      </div>
      <p className="mt-4 text-xs text-slate-500">
        The timer is informational. The server confirms whether this offer is still available.
      </p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onReject}
          disabled={processing}
          className="rounded-lg border border-red-300 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
        >
          Reject
        </button>
        <button
          type="button"
          onClick={onAccept}
          disabled={processing}
          className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {processing ? 'Processing' : 'Accept'}
        </button>
      </div>
    </article>
  );
}
