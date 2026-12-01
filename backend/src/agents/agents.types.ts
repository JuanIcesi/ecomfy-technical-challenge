import { AgentStatus, Prisma } from '@prisma/client';

export const agentRelations = {
  campaigns: {
    include: {
      campaign: true,
    },
  },
  products: {
    include: {
      product: true,
    },
  },
} satisfies Prisma.AgentInclude;

export type AgentWithRelations = Prisma.AgentGetPayload<{
  include: typeof agentRelations;
}>;

export interface AgentResponse {
  id: string;
  name: string;
  email: string;
  status: AgentStatus;
  isConnected: boolean;
  receivedCalls: number;
  acceptedCalls: number;
  campaigns: Array<{ id: string; name: string }>;
  products: Array<{ id: string; name: string }>;
  createdAt: Date;
  updatedAt: Date;
}
