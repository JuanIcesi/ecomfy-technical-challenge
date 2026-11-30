import { ChevronDown, Pencil } from 'lucide-react';
import type { Agent, AgentStatus } from '../types/agents';
import { EmptyState } from './EmptyState';
import { StatusBadge } from './StatusBadge';

const statuses: AgentStatus[] = ['AVAILABLE', 'BUSY', 'OFFLINE'];

interface AgentTableProps {
  agents: Agent[];
  hasActiveFilters: boolean;
  updatingStatusId: string | null;
  onEdit: (agent: Agent) => void;
  onStatusChange: (agent: Agent, status: AgentStatus) => void;
}

function AssociationList({ values }: { values: Agent['campaigns'] }) {
  if (values.length === 0) return <span className="text-slate-400">None</span>;

  return (
    <div className="flex max-w-xs flex-wrap gap-1.5">
      {values.map((value) => (
        <span
          key={value.id}
          className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700"
        >
          {value.name}
        </span>
      ))}
    </div>
  );
}

export function AgentTable({
  agents,
  hasActiveFilters,
  updatingStatusId,
  onEdit,
  onStatusChange,
}: AgentTableProps) {
  if (agents.length === 0) {
    return (
      <EmptyState
        title={hasActiveFilters ? 'No agents match these filters' : 'No agents yet'}
        description={
          hasActiveFilters
            ? 'Adjust your search or filters to see more results.'
            : 'Create the first agent when you are ready to build your routing team.'
        }
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1180px] border-collapse text-left">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <th className="px-5 py-3.5">Agent</th>
            <th className="px-5 py-3.5">Email</th>
            <th className="px-5 py-3.5">Operational Status</th>
            <th className="px-5 py-3.5">Presence</th>
            <th className="px-5 py-3.5">Received Calls</th>
            <th className="px-5 py-3.5">Accepted Calls</th>
            <th className="px-5 py-3.5">Campaigns</th>
            <th className="px-5 py-3.5">Products</th>
            <th className="px-5 py-3.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {agents.map((agent) => (
            <tr key={agent.id} className="align-top hover:bg-slate-50/70">
              <td className="px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-blue-50 text-sm font-bold text-blue-700">
                    {agent.name
                      .split(' ')
                      .slice(0, 2)
                      .map((part) => part[0])
                      .join('')
                      .toUpperCase()}
                  </div>
                  <span className="font-semibold text-slate-900">{agent.name}</span>
                </div>
              </td>
              <td className="px-5 py-4 text-sm text-slate-600">{agent.email}</td>
              <td className="px-5 py-4"><StatusBadge status={agent.status} /></td>
              <td className="px-5 py-4">
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${agent.isConnected ? 'text-emerald-700' : 'text-slate-500'}`}>
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  {agent.isConnected ? 'Connected' : 'Disconnected'}
                </span>
              </td>
              <td className="px-5 py-4 text-sm font-semibold text-slate-700">{agent.receivedCalls}</td>
              <td className="px-5 py-4 text-sm font-semibold text-slate-700">{agent.acceptedCalls}</td>
              <td className="px-5 py-4 text-sm"><AssociationList values={agent.campaigns} /></td>
              <td className="px-5 py-4 text-sm"><AssociationList values={agent.products} /></td>
              <td className="px-5 py-4">
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onEdit(agent)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
                    aria-label={`Edit ${agent.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <div className="relative">
                    <label className="sr-only" htmlFor={`status-${agent.id}`}>
                      Change status for {agent.name}
                    </label>
                    <select
                      id={`status-${agent.id}`}
                      value={agent.status}
                      disabled={updatingStatusId === agent.id}
                      onChange={(event) =>
                        onStatusChange(agent, event.target.value as AgentStatus)
                      }
                      className="appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-8 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
                    >
                      {statuses.map((status) => (
                        <option key={status} value={status}>
                          Set {status.charAt(0) + status.slice(1).toLowerCase()}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  </div>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
