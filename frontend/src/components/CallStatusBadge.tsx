import type { CallStatus } from '../types/calls';

const statusStyles: Record<CallStatus, string> = {
  RECEIVED: 'bg-blue-50 text-blue-700 ring-blue-200',
  RINGING: 'bg-amber-50 text-amber-700 ring-amber-200',
  ASSIGNED: 'bg-violet-50 text-violet-700 ring-violet-200',
  CONNECTED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  COMPLETED: 'bg-slate-100 text-slate-700 ring-slate-200',
  NO_ANSWER: 'bg-orange-50 text-orange-700 ring-orange-200',
  CANCELED: 'bg-slate-100 text-slate-600 ring-slate-200',
  FAILED: 'bg-red-50 text-red-700 ring-red-200',
};

export function CallStatusBadge({ status }: { status: CallStatus }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusStyles[status]}`}
    >
      {status.replace('_', ' ')}
    </span>
  );
}
