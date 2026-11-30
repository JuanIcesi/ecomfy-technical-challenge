import { ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CallResponse } from '../types/calls';
import { formatDateTime, formatDuration, shortId } from '../utils/format';
import { CallStatusBadge } from './CallStatusBadge';
import { EmptyState } from './EmptyState';

interface CallTableProps {
  calls: CallResponse[];
  hasActiveFilters: boolean;
}

export function CallTable({ calls, hasActiveFilters }: CallTableProps) {
  if (calls.length === 0) {
    return (
      <EmptyState
        title={hasActiveFilters ? 'No calls match these filters' : 'No calls received yet'}
        description={
          hasActiveFilters
            ? 'Adjust your search or filters to see more results.'
            : 'Calls created through the simulator will appear here.'
        }
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1500px] border-collapse text-left">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
            {[
              'Call ID',
              'Origin Number',
              'Campaign',
              'Product',
              'Received At',
              'Status',
              'Winning Agent',
              'Assignment Time',
              'Ringing Time',
              'Connection Time',
              'Actions',
            ].map((heading) => (
              <th key={heading} className="px-4 py-3.5">{heading}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {calls.map((call) => (
            <tr key={call.id} className="hover:bg-slate-50/70">
              <td className="px-4 py-4 font-mono text-xs font-semibold text-slate-700" title={call.id}>
                {shortId(call.id)}
              </td>
              <td className="px-4 py-4 text-sm font-medium text-slate-900">{call.originNumber}</td>
              <td className="px-4 py-4 text-sm text-slate-600">{call.campaign.name}</td>
              <td className="px-4 py-4 text-sm text-slate-600">{call.product.name}</td>
              <td className="px-4 py-4 text-sm text-slate-600">{formatDateTime(call.receivedAt)}</td>
              <td className="px-4 py-4"><CallStatusBadge status={call.status} /></td>
              <td className="px-4 py-4 text-sm text-slate-600">{call.winnerAgent?.name ?? '—'}</td>
              <td className="px-4 py-4 text-sm text-slate-600">{formatDuration(call.assignmentTimeMs)}</td>
              <td className="px-4 py-4 text-sm text-slate-600">{formatDuration(call.ringingTimeMs)}</td>
              <td className="px-4 py-4 text-sm text-slate-600">{formatDuration(call.connectionTimeMs)}</td>
              <td className="px-4 py-4">
                <Link
                  to={`/calls/${call.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Details
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
