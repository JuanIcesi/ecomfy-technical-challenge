export type AgentStatus = 'AVAILABLE' | 'BUSY' | 'OFFLINE';

export interface Campaign {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

export interface Product {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

export interface AgentAssociation {
  id: string;
  name: string;
}

export interface Agent {
  id: string;
  name: string;
  email: string;
  status: AgentStatus;
  campaigns: AgentAssociation[];
  products: AgentAssociation[];
  isConnected: boolean;
  receivedCalls: number;
  acceptedCalls: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAgentInput {
  name: string;
  email: string;
  status?: AgentStatus;
  campaignIds: string[];
  productIds: string[];
}

export interface UpdateAgentInput {
  name?: string;
  email?: string;
  campaignIds?: string[];
  productIds?: string[];
}
