import { io, type Socket } from 'socket.io-client';
import type { Agent } from '../types/agents';
import type {
  CallOffer,
  CallResponse,
  OfferUpdatedPayload,
} from '../types/calls';
import { API_URL } from './api';

export interface AgentJoinAcknowledgement {
  ok: boolean;
  message?: string;
}

interface ServerToClientEvents {
  'call:offered': (offer: CallOffer) => void;
  'call:updated': (call: CallResponse) => void;
  'offer:updated': (offer: OfferUpdatedPayload) => void;
  'agent:updated': (agent: Agent) => void;
  'metrics:updated': (payload: { changed: true }) => void;
}

interface ClientToServerEvents {
  'agent:join': (
    payload: { agentId: string },
    acknowledgement: (response: AgentJoinAcknowledgement) => void,
  ) => void;
}

export type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function createRealtimeSocket(): RealtimeSocket {
  return io(API_URL, {
    autoConnect: false,
    reconnection: true,
  });
}
