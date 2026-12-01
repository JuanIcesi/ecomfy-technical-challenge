import { CircleAlert, CircleCheck, LoaderCircle, ServerOff } from 'lucide-react';
import type { SystemStatus as SystemStatusValue } from '../types/api';

const statusConfig = {
  checking: {
    label: 'Checking system',
    detail: 'Contacting the API',
    icon: LoaderCircle,
    className: 'bg-amber-50 text-amber-700 ring-amber-200',
    iconClassName: 'animate-spin',
  },
  operational: {
    label: 'All systems operational',
    detail: 'API and database connected',
    icon: CircleCheck,
    className: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    iconClassName: '',
  },
  'database-unavailable': {
    label: 'Database unavailable',
    detail: 'API online, database disconnected',
    icon: CircleAlert,
    className: 'bg-amber-50 text-amber-700 ring-amber-200',
    iconClassName: '',
  },
  'backend-unavailable': {
    label: 'Backend unavailable',
    detail: 'Database status is unknown',
    icon: ServerOff,
    className: 'bg-red-50 text-red-700 ring-red-200',
    iconClassName: '',
  },
} satisfies Record<SystemStatusValue, object>;

interface SystemStatusProps {
  status: SystemStatusValue;
  compact?: boolean;
}

export function SystemStatus({ status, compact = false }: SystemStatusProps) {
  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <div
      className={`inline-flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm ring-1 ring-inset ${config.className}`}
      role="status"
      aria-label={compact ? config.label : undefined}
      title={compact ? config.label : undefined}
    >
      <Icon className={`h-4 w-4 shrink-0 ${config.iconClassName}`} />
      <span className={compact ? 'sr-only font-semibold sm:not-sr-only' : 'font-semibold'}>
        {config.label}
      </span>
      {!compact && (
        <span className="hidden text-xs opacity-80 xl:inline">{config.detail}</span>
      )}
    </div>
  );
}
