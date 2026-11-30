export type CallStatus =
  | 'RECEIVED'
  | 'RINGING'
  | 'ASSIGNED'
  | 'CONNECTED'
  | 'COMPLETED'
  | 'NO_ANSWER'
  | 'CANCELED'
  | 'FAILED';

export type OfferStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'CANCELED'
  | 'EXPIRED';

export interface CallAssociation {
  id: string;
  name: string;
}

export interface CallResponse {
  id: string;
  externalCallId: string;
  originNumber: string;
  campaign: CallAssociation;
  product: CallAssociation;
  status: CallStatus;
  winnerAgent: CallAssociation | null;
  receivedAt: string;
  ringingAt: string | null;
  expiresAt: string | null;
  assignedAt: string | null;
  connectedAt: string | null;
  endedAt: string | null;
  assignmentTimeMs: number | null;
  ringingTimeMs: number | null;
  connectionTimeMs: number | null;
  failureReason: string | null;
  offerCount: number;
}

export interface CallEvent {
  id: string;
  callId: string;
  agentId: string | null;
  type: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface CallOffer {
  id: string;
  agentId: string;
  status: OfferStatus;
  offeredAt: string;
  respondedAt: string | null;
  call: CallResponse;
}

export interface OfferUpdatedPayload {
  id: string;
  callId: string;
  agentId: string;
  status: OfferStatus;
}

export interface IncomingCallInput {
  externalEventId: string;
  externalCallId: string;
  originNumber: string;
  campaignId: string;
  productId: string;
}

export interface IncomingCallResponse {
  duplicate: boolean;
  call: CallResponse;
}

export interface OverviewMetrics {
  incomingCalls: number;
  ringingCalls: number;
  assignedCalls: number;
  unansweredCalls: number;
  completedCalls: number;
  canceledCalls: number;
  failedCalls: number;
  totalAgents: number;
  availableAgents: number;
  busyAgents: number;
  offlineAgents: number;
  averageAssignmentTimeMs: number | null;
  averageRingingTimeMs: number | null;
  averageConnectionTimeMs: number | null;
}
