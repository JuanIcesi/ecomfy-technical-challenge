import {
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Plus,
  Search,
  UserCheck,
  UserRound,
  UserRoundX,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AgentForm, type AgentFormValues } from '../components/AgentForm';
import { AgentTable } from '../components/AgentTable';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { MetricCard } from '../components/MetricCard';
import {
  createAgent,
  getAgents,
  getCampaigns,
  getProducts,
  updateAgent,
  updateAgentStatus,
} from '../services/agents';
import { createRealtimeSocket } from '../services/realtime';
import type {
  Agent,
  AgentStatus,
  Campaign,
  Product,
} from '../types/agents';

type FormSelection = Agent | null | undefined;

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred. Please try again.';
}

export function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [formSelection, setFormSelection] = useState<FormSelection>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AgentStatus | ''>('');
  const [campaignFilter, setCampaignFilter] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    Promise.all([
        getAgents(),
        getCampaigns(),
        getProducts(),
      ])
      .then(([agentData, campaignData, productData]) => {
        if (!active) return;
        setAgents(agentData);
        setCampaigns(campaignData);
        setProducts(productData);
      })
      .catch((error: unknown) => {
        if (active) setLoadError(errorMessage(error));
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
    socket.on('agent:updated', (updatedAgent) => {
      setAgents((current) =>
        current.map((agent) =>
          agent.id === updatedAgent.id ? updatedAgent : agent,
        ),
      );
    });
    socket.connect();
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);

  function retryLoadData(): void {
    setLoading(true);
    setLoadError(null);
    setRefreshKey((current) => current + 1);
  }

  const metrics = useMemo(
    () => ({
      total: agents.length,
      available: agents.filter((agent) => agent.status === 'AVAILABLE').length,
      busy: agents.filter((agent) => agent.status === 'BUSY').length,
      offline: agents.filter((agent) => agent.status === 'OFFLINE').length,
    }),
    [agents],
  );

  const filteredAgents = useMemo(() => {
    const query = search.trim().toLowerCase();

    return agents.filter((agent) => {
      const matchesSearch =
        !query ||
        agent.name.toLowerCase().includes(query) ||
        agent.email.toLowerCase().includes(query);
      const matchesStatus = !statusFilter || agent.status === statusFilter;
      const matchesCampaign =
        !campaignFilter ||
        agent.campaigns.some((campaign) => campaign.id === campaignFilter);
      const matchesProduct =
        !productFilter || agent.products.some((product) => product.id === productFilter);

      return matchesSearch && matchesStatus && matchesCampaign && matchesProduct;
    });
  }, [agents, campaignFilter, productFilter, search, statusFilter]);

  const hasActiveFilters = Boolean(
    search || statusFilter || campaignFilter || productFilter,
  );

  function openCreateForm(): void {
    setSubmitError(null);
    setFormSelection(null);
  }

  function openEditForm(agent: Agent): void {
    setSubmitError(null);
    setFormSelection(agent);
  }

  function closeForm(): void {
    if (!submitting) setFormSelection(undefined);
  }

  async function handleFormSubmit(values: AgentFormValues): Promise<void> {
    setSubmitting(true);
    setSubmitError(null);
    setSuccessMessage(null);

    try {
      if (formSelection) {
        const updated = await updateAgent(formSelection.id, {
          name: values.name,
          email: values.email,
          campaignIds: values.campaignIds,
          productIds: values.productIds,
        });
        setAgents((current) =>
          current.map((agent) => (agent.id === updated.id ? updated : agent)),
        );
        setSuccessMessage(`${updated.name} was updated successfully.`);
      } else {
        const created = await createAgent({
          name: values.name,
          email: values.email,
          status: values.status,
          campaignIds: values.campaignIds,
          productIds: values.productIds,
        });
        setAgents((current) => [created, ...current]);
        setSuccessMessage(`${created.name} was created successfully.`);
      }

      setFormSelection(undefined);
    } catch (error) {
      setSubmitError(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(agent: Agent, status: AgentStatus): Promise<void> {
    if (agent.status === status) return;

    setUpdatingStatusId(agent.id);
    setActionError(null);
    setSuccessMessage(null);

    try {
      const updated = await updateAgentStatus(agent.id, status);
      setAgents((current) =>
        current.map((currentAgent) =>
          currentAgent.id === updated.id ? updated : currentAgent,
        ),
      );
      setSuccessMessage(`${updated.name} is now ${status.toLowerCase()}.`);
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setUpdatingStatusId(null);
    }
  }

  function clearFilters(): void {
    setSearch('');
    setStatusFilter('');
    setCampaignFilter('');
    setProductFilter('');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <p className="text-sm font-semibold text-blue-600">Team management</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Agents
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            Manage agent profiles, availability, and eligibility for call routing.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateForm}
          disabled={loading || Boolean(loadError)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Add Agent
        </button>
      </div>

      {loading ? (
        <LoadingState label="Loading agents" />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={retryLoadData} />
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Agent summary">
            <MetricCard label="Total Agents" value={metrics.total} icon={Users} tone="blue" />
            <MetricCard label="Operationally Available" value={metrics.available} detail="Presence shown in table" icon={UserCheck} tone="green" />
            <MetricCard label="Busy Agents" value={metrics.busy} icon={UserRound} tone="amber" />
            <MetricCard label="Offline Agents" value={metrics.offline} icon={UserRoundX} tone="slate" />
          </section>

          {successMessage && (
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <p className="flex-1 font-medium">{successMessage}</p>
              <button
                type="button"
                onClick={() => setSuccessMessage(null)}
                className="rounded p-1 hover:bg-emerald-100"
                aria-label="Dismiss confirmation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {actionError && (
            <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="flex-1">{actionError}</p>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="rounded p-1 hover:bg-red-100"
                aria-label="Dismiss error"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 p-4 sm:p-5">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(260px,1.5fr)_repeat(3,minmax(150px,1fr))_auto]">
                <div className="relative">
                  <label htmlFor="agent-search" className="sr-only">Search agents</label>
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="agent-search"
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search name or email"
                    className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm shadow-sm placeholder:text-slate-400"
                  />
                </div>

                <FilterSelect
                  label="Status"
                  value={statusFilter}
                  onChange={(value) => setStatusFilter(value as AgentStatus | '')}
                  options={[
                    { value: 'AVAILABLE', label: 'Available' },
                    { value: 'BUSY', label: 'Busy' },
                    { value: 'OFFLINE', label: 'Offline' },
                  ]}
                />
                <FilterSelect
                  label="Campaign"
                  value={campaignFilter}
                  onChange={setCampaignFilter}
                  options={campaigns.map((campaign) => ({
                    value: campaign.id,
                    label: campaign.name,
                  }))}
                />
                <FilterSelect
                  label="Product"
                  value={productFilter}
                  onChange={setProductFilter}
                  options={products.map((product) => ({
                    value: product.id,
                    label: product.name,
                  }))}
                />
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="rounded-lg px-3 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50"
                  >
                    Clear filters
                  </button>
                )}
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Showing {filteredAgents.length} of {agents.length} agents
              </p>
            </div>

            <AgentTable
              agents={filteredAgents}
              hasActiveFilters={hasActiveFilters}
              updatingStatusId={updatingStatusId}
              onEdit={openEditForm}
              onStatusChange={(agent, status) => void handleStatusChange(agent, status)}
            />
          </section>
        </>
      )}

      {formSelection !== undefined && (
        <AgentForm
          key={formSelection?.id ?? 'create-agent'}
          agent={formSelection}
          campaigns={campaigns}
          products={products}
          submitting={submitting}
          submitError={submitError}
          onClose={closeForm}
          onSubmit={(values) => void handleFormSubmit(values)}
        />
      )}
    </div>
  );
}

interface FilterSelectProps {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

function FilterSelect({ label, value, options, onChange }: FilterSelectProps) {
  return (
    <div className="relative">
      <label htmlFor={`filter-${label}`} className="sr-only">
        Filter by {label.toLowerCase()}
      </label>
      <select
        id={`filter-${label}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full appearance-none rounded-lg border border-slate-300 bg-white py-2.5 pl-3 pr-9 text-sm text-slate-700 shadow-sm"
      >
        <option value="">All {label.toLowerCase()}s</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
    </div>
  );
}
