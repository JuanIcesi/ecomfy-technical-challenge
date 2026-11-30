import type {
  CallEvent,
  CallOffer,
  CallResponse,
  IncomingCallInput,
  IncomingCallResponse,
} from '../types/calls';
import { apiRequest } from './api';

export function simulateIncomingCall(
  input: IncomingCallInput,
): Promise<IncomingCallResponse> {
  return apiRequest<IncomingCallResponse>('/calls/incoming', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function getCalls(signal?: AbortSignal): Promise<CallResponse[]> {
  return apiRequest<CallResponse[]>('/calls', { signal });
}

export function getCall(id: string, signal?: AbortSignal): Promise<CallResponse> {
  return apiRequest<CallResponse>(`/calls/${id}`, { signal });
}

export function getCallEvents(
  id: string,
  signal?: AbortSignal,
): Promise<CallEvent[]> {
  return apiRequest<CallEvent[]>(`/calls/${id}/events`, { signal });
}

export function getAgentOffers(
  agentId: string,
  signal?: AbortSignal,
): Promise<CallOffer[]> {
  return apiRequest<CallOffer[]>(`/agents/${agentId}/offers`, { signal });
}

export function getAgentActiveCall(
  agentId: string,
  signal?: AbortSignal,
): Promise<CallResponse | null> {
  return apiRequest<CallResponse | null>(`/agents/${agentId}/active-call`, {
    signal,
  });
}

export function acceptCall(callId: string, agentId: string): Promise<CallResponse> {
  return apiRequest<CallResponse>(`/calls/${callId}/accept`, {
    method: 'POST',
    body: JSON.stringify({ agentId }),
  });
}

export function rejectCall(callId: string, agentId: string): Promise<CallResponse> {
  return apiRequest<CallResponse>(`/calls/${callId}/reject`, {
    method: 'POST',
    body: JSON.stringify({ agentId }),
  });
}

export function cancelCall(callId: string): Promise<CallResponse> {
  return apiRequest<CallResponse>(`/calls/${callId}/cancel`, { method: 'POST' });
}

export function endCall(callId: string, agentId: string): Promise<CallResponse> {
  return apiRequest<CallResponse>(`/calls/${callId}/end`, {
    method: 'POST',
    body: JSON.stringify({ agentId }),
  });
}
