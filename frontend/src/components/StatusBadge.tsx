import type { AgentStatus } from '../types/agents';

const statusConfig: Record<AgentStatus, { label: string; className: string }> = {
  AVAILABLE: {
    label: 'Available',
    className: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  BUSY: {
    label: 'Busy',
    className: 'bg-amber-50 text-amber-700 ring-amber-200',
  },
  OFFLINE: {
    label: 'Offline',
    className: 'bg-slate-100 text-slate-600 ring-slate-200',
  },
};

interface StatusBadgeProps {
  status: AgentStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const config = statusConfig[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${config.className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {config.label}
    </span>
  );
}
