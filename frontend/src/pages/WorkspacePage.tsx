import {
  ChevronDown,
  CircleAlert,
  Headphones,
  RefreshCw,
  UserRound,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ActiveCallPanel } from '../components/ActiveCallPanel';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { OfferCard } from '../components/OfferCard';
import { StatusBadge } from '../components/StatusBadge';
import { getAgent, getAgents, updateAgentStatus } from '../services/agents';
import {
  acceptCall,
  endCall,
  getAgentActiveCall,
  getAgentOffers,
  rejectCall,
} from '../services/calls';
import { ApiError } from '../services/api';
import { createRealtimeSocket } from '../services/realtime';
import type { Agent, AgentStatus } from '../types/agents';
import type { CallOffer, CallResponse } from '../types/calls';

type RealtimeState = 'disconnected' | 'connecting' | 'identified' | 'error';

const terminalStatuses = ['COMPLETED', 'NO_ANSWER', 'CANCELED', 'FAILED'];

export function WorkspacePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedAgentId = searchParams.get('agentId') ?? '';
  const [agents, setAgents] = useState<Agent[]>([]);
  const [offers, setOffers] = useState<CallOffer[]>([]);
  const [activeCall, setActiveCall] = useState<CallResponse | null>(null);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [realtimeState, setRealtimeState] = useState<RealtimeState>('disconnected');
  const [processingOfferId, setProcessingOfferId] = useState<string | null>(null);
  const [endingCall, setEndingCall] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const sessionVersion = useRef(0);
  const lastOfferEventAt = useRef(0);
  const lastCallEventAt = useRef(0);
  const lastAgentEventAt = useRef(0);

  useEffect(() => {
    let active = true;
    getAgents()
      .then((data) => {
        if (active) setAgents(data);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load agents.');
      })
      .finally(() => {
        if (active) setAgentsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const syncSession = useCallback(async (agentId: string, version: number) => {
    const requestStartedAt = Date.now();
    setSessionLoading(true);
    try {
      const [offerData, callData, agentData] = await Promise.all([
        getAgentOffers(agentId),
        getAgentActiveCall(agentId),
        getAgent(agentId),
      ]);
      if (sessionVersion.current !== version) return;
      if (lastOfferEventAt.current < requestStartedAt) setOffers(offerData);
      if (lastCallEventAt.current < requestStartedAt) setActiveCall(callData);
      if (lastAgentEventAt.current < requestStartedAt) {
        setAgents((current) =>
          current.map((agent) => (agent.id === agentData.id ? agentData : agent)),
        );
      }
    } catch (syncError) {
      if (sessionVersion.current === version) {
        setError(syncError instanceof Error ? syncError.message : 'Unable to synchronize agent state.');
      }
    } finally {
      if (sessionVersion.current === version) setSessionLoading(false);
    }
  }, []);

  useEffect(() => {
    sessionVersion.current += 1;
    const version = sessionVersion.current;
    lastOfferEventAt.current = 0;
    lastCallEventAt.current = 0;
    lastAgentEventAt.current = 0;
    queueMicrotask(() => {
      if (sessionVersion.current !== version) return;
      setOffers([]);
      setActiveCall(null);
      setError(null);
      setNotice(null);
      setRealtimeState(selectedAgentId ? 'connecting' : 'disconnected');
      setSessionLoading(Boolean(selectedAgentId));
    });

    if (!selectedAgentId) {
      return;
    }

    queueMicrotask(() => {
      if (sessionVersion.current === version) {
        void syncSession(selectedAgentId, version);
      }
    });
    const socket = createRealtimeSocket();

    function identifyAgent(): void {
      setRealtimeState('connecting');
      const timeout = window.setTimeout(() => {
        if (sessionVersion.current === version) {
          setRealtimeState('error');
          setError('The real-time session could not identify this agent.');
        }
      }, 5000);

      socket.emit('agent:join', { agentId: selectedAgentId }, (acknowledgement) => {
        window.clearTimeout(timeout);
        if (sessionVersion.current !== version) return;
        if (!acknowledgement.ok) {
          setRealtimeState('error');
          setError(acknowledgement.message ?? 'Unable to identify the agent session.');
          return;
        }
        setRealtimeState('identified');
        void syncSession(selectedAgentId, version);
      });
    }

    socket.on('connect', identifyAgent);
    socket.on('disconnect', () => {
      if (sessionVersion.current === version) setRealtimeState('disconnected');
    });
    socket.on('call:offered', (offer) => {
      if (offer.agentId !== selectedAgentId || sessionVersion.current !== version) return;
      lastOfferEventAt.current = Date.now();
      setOffers((current) => {
        const exists = current.some((item) => item.id === offer.id);
        return exists
          ? current.map((item) => (item.id === offer.id ? offer : item))
          : [...current, offer];
      });
    });
    socket.on('offer:updated', (updatedOffer) => {
      if (updatedOffer.agentId !== selectedAgentId || sessionVersion.current !== version) return;
      lastOfferEventAt.current = Date.now();
      setOffers((current) =>
        updatedOffer.status === 'PENDING'
          ? current
          : current.filter((offer) => offer.id !== updatedOffer.id),
      );
    });
    socket.on('call:updated', (updatedCall) => {
      if (sessionVersion.current !== version) return;
      lastCallEventAt.current = Date.now();
      if (updatedCall.winnerAgent?.id === selectedAgentId && !terminalStatuses.includes(updatedCall.status)) {
        setActiveCall(updatedCall);
      } else {
        setActiveCall((current) =>
          current?.id === updatedCall.id && terminalStatuses.includes(updatedCall.status)
            ? null
            : current,
        );
      }
      if (updatedCall.status !== 'RINGING') {
        setOffers((current) => current.filter((offer) => offer.call.id !== updatedCall.id));
      }
    });
    socket.on('agent:updated', (updatedAgent) => {
      if (updatedAgent.id !== selectedAgentId || sessionVersion.current !== version) return;
      lastAgentEventAt.current = Date.now();
      setAgents((current) =>
        current.map((agent) => (agent.id === updatedAgent.id ? updatedAgent : agent)),
      );
    });
    socket.connect();

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [selectedAgentId, syncSession]);

  const selectedAgent = useMemo(
    () => agents.find((agent) => agent.id === selectedAgentId) ?? null,
    [agents, selectedAgentId],
  );

  async function refreshAgent(): Promise<void> {
    if (!selectedAgentId) return;
    setError(null);
    await syncSession(selectedAgentId, sessionVersion.current);
  }

  async function handleAccept(offer: CallOffer): Promise<void> {
    if (!selectedAgentId) return;
    setProcessingOfferId(offer.id);
    setError(null);
    setNotice(null);
    try {
      const call = await acceptCall(offer.call.id, selectedAgentId);
      setOffers((current) => current.filter((item) => item.id !== offer.id));
      if (call.winnerAgent?.id === selectedAgentId) {
        setActiveCall(call);
        setNotice('Call accepted. This agent won the assignment.');
      } else {
        setNotice('The call was updated, but this agent did not win the assignment.');
      }
      await refreshAgent();
    } catch (acceptError) {
      if (acceptError instanceof ApiError && acceptError.status === 409) {
        setNotice('This call is no longer available. Agent state has been refreshed.');
        await refreshAgent();
      } else {
        setError(acceptError instanceof Error ? acceptError.message : 'Unable to accept the call.');
      }
    } finally {
      setProcessingOfferId(null);
    }
  }

  async function handleReject(offer: CallOffer): Promise<void> {
    if (!selectedAgentId) return;
    setProcessingOfferId(offer.id);
    setError(null);
    try {
      await rejectCall(offer.call.id, selectedAgentId);
      setOffers((current) => current.filter((item) => item.id !== offer.id));
      setNotice('Offer rejected.');
    } catch (rejectError) {
      setError(rejectError instanceof Error ? rejectError.message : 'Unable to reject the call.');
    } finally {
      setProcessingOfferId(null);
    }
  }

  async function handleEndCall(): Promise<void> {
    if (!selectedAgentId || !activeCall) return;
    setEndingCall(true);
    setError(null);
    try {
      await endCall(activeCall.id, selectedAgentId);
      setActiveCall(null);
      setNotice('Call ended successfully.');
      await refreshAgent();
    } catch (endError) {
      setError(endError instanceof Error ? endError.message : 'Unable to end the call.');
    } finally {
      setEndingCall(false);
    }
  }

  async function handleStatusChange(status: AgentStatus): Promise<void> {
    if (!selectedAgentId || !selectedAgent) return;
    if (activeCall && status === 'AVAILABLE') {
      setError('End the active call before setting this agent to Available.');
      return;
    }
    setUpdatingStatus(true);
    setError(null);
    try {
      const updated = await updateAgentStatus(selectedAgentId, status);
      setAgents((current) =>
        current.map((agent) => (agent.id === updated.id ? updated : agent)),
      );
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Unable to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  }

  if (agentsLoading) return <LoadingState label="Loading agents" />;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-blue-600">Agent call handling</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Agent Workspace</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 sm:text-base">
          Select an agent to open an isolated real-time session. The agent ID remains in the URL for multi-tab demonstrations.
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <label htmlFor="workspace-agent" className="text-sm font-semibold text-slate-700">Agent session</label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <select
              id="workspace-agent"
              value={selectedAgentId}
              onChange={(event) => {
                const value = event.target.value;
                setSearchParams(value ? { agentId: value } : {});
              }}
              className="w-full min-w-0 max-w-full appearance-none rounded-lg border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm shadow-sm"
            >
              <option value="">Select an agent</option>
              {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name} · {agent.email}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          </div>
          {selectedAgentId && (
            <button type="button" onClick={() => void refreshAgent()} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              <RefreshCw className="h-4 w-4" />
              Refresh state
            </button>
          )}
        </div>
      </section>

      {!selectedAgentId ? (
        <EmptyState title="Select an agent session" description="Choose an agent to receive offers and manage active calls in this browser tab." />
      ) : !selectedAgent ? (
        <ErrorState message="The selected agent is not available." />
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="flex items-center gap-3">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-blue-600"><UserRound className="h-5 w-5" /></div>
                <div><h2 className="font-bold text-slate-900">{selectedAgent.name}</h2><p className="text-sm text-slate-500">{selectedAgent.email}</p></div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={selectedAgent.status} />
                <ConnectionBadge connected={selectedAgent.isConnected} connectedLabel="Agent present" disconnectedLabel="Agent not present" />
                <ConnectionBadge connected={realtimeState === 'identified'} connectedLabel="Session identified" disconnectedLabel={realtimeState === 'connecting' ? 'Identifying' : 'Realtime interrupted'} />
              </div>
            </div>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
              <label htmlFor="workspace-status" className="text-sm font-semibold text-slate-700">Operational status</label>
              <div className="relative sm:w-48">
                <select
                  id="workspace-status"
                  value={selectedAgent.status}
                  disabled={updatingStatus}
                  onChange={(event) => void handleStatusChange(event.target.value as AgentStatus)}
                  className="w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 text-sm shadow-sm disabled:opacity-60"
                >
                  <option value="AVAILABLE" disabled={Boolean(activeCall)}>Available</option>
                  <option value="BUSY">Busy</option>
                  <option value="OFFLINE">Offline</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              </div>
            </div>
          </section>

          {realtimeState === 'disconnected' && (
            <div className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800" role="status">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              Real-time notifications are temporarily interrupted. Existing state has not been changed.
            </div>
          )}
          {error && <ErrorState title="Workspace action failed" message={error} />}
          {notice && <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm font-medium text-blue-800" role="status">{notice}</div>}

          {activeCall && <ActiveCallPanel call={activeCall} ending={endingCall} onEnd={() => void handleEndCall()} />}

          <section>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div><h2 className="font-bold text-slate-900">Pending offers</h2><p className="mt-1 text-sm text-slate-500">Every valid offer is shown independently.</p></div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{offers.length} pending</span>
            </div>
            {sessionLoading && offers.length === 0 ? (
              <LoadingState label="Synchronizing agent state" />
            ) : offers.length === 0 ? (
              <div className="grid min-h-48 place-items-center rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
                <div><Headphones className="mx-auto h-7 w-7 text-slate-400" /><p className="mt-3 text-sm font-semibold text-slate-700">No pending offers</p><p className="mt-1 text-sm text-slate-500">New offers will appear here after the server notifies this agent.</p></div>
              </div>
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                {offers.map((offer) => (
                  <OfferCard
                    key={offer.id}
                    offer={offer}
                    processing={processingOfferId === offer.id}
                    onAccept={() => void handleAccept(offer)}
                    onReject={() => void handleReject(offer)}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
