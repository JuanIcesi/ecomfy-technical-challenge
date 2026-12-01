import { CallEventType, CallOfferStatus, CallStatus, Prisma } from '@prisma/client';

export const callInclude = {
  campaign: { select: { id: true, name: true } },
  product: { select: { id: true, name: true } },
  winnerAgent: { select: { id: true, name: true } },
  _count: { select: { offers: true } },
} satisfies Prisma.CallInclude;

export type CallWithRelations = Prisma.CallGetPayload<{
  include: typeof callInclude;
}>;

export interface CallResponse {
  id: string;
  externalCallId: string;
  originNumber: string;
  campaign: { id: string; name: string };
  product: { id: string; name: string };
  status: CallStatus;
  winnerAgent: { id: string; name: string } | null;
  receivedAt: Date;
  ringingAt: Date | null;
  expiresAt: Date | null;
  assignedAt: Date | null;
  connectedAt: Date | null;
  endedAt: Date | null;
  assignmentTimeMs: number | null;
  ringingTimeMs: number | null;
  connectionTimeMs: number | null;
  failureReason: string | null;
  offerCount: number;
}

export interface CallOfferResponse {
  id: string;
  callId: string;
  agentId: string;
  status: CallOfferStatus;
  offeredAt: Date;
  respondedAt: Date | null;
  call: CallResponse;
}

export interface CallEventResponse {
  id: string;
  callId: string;
  agentId: string | null;
  type: CallEventType;
  metadata: Prisma.JsonValue | null;
  createdAt: Date;
}

function differenceMs(end: Date | null, start: Date | null): number | null {
  return end && start ? end.getTime() - start.getTime() : null;
}

export function toCallResponse(call: CallWithRelations): CallResponse {
  const ringingEnd = call.assignedAt ?? call.endedAt;

  return {
    id: call.id,
    externalCallId: call.externalCallId,
    originNumber: call.originNumber,
    campaign: call.campaign,
    product: call.product,
    status: call.status,
    winnerAgent: call.winnerAgent,
    receivedAt: call.receivedAt,
    ringingAt: call.ringingAt,
    expiresAt: call.expiresAt,
    assignedAt: call.assignedAt,
    connectedAt: call.connectedAt,
    endedAt: call.endedAt,
    assignmentTimeMs: differenceMs(call.assignedAt, call.receivedAt),
    ringingTimeMs: differenceMs(ringingEnd, call.ringingAt),
    connectionTimeMs: differenceMs(call.connectedAt, call.assignedAt),
    failureReason: call.failureReason,
    offerCount: call._count.offers,
  };
}
