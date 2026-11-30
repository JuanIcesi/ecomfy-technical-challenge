interface ConnectionBadgeProps {
  connected: boolean;
  connectedLabel?: string;
  disconnectedLabel?: string;
}

export function ConnectionBadge({
  connected,
  connectedLabel = 'Connected',
  disconnectedLabel = 'Disconnected',
}: ConnectionBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
        connected
          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
          : 'bg-slate-100 text-slate-600 ring-slate-200'
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {connected ? connectedLabel : disconnectedLabel}
    </span>
  );
}
