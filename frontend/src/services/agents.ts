import type {
  Agent,
  AgentStatus,
  Campaign,
  CreateAgentInput,
  Product,
  UpdateAgentInput,
} from '../types/agents';
import { apiRequest } from './api';

export function getAgents(signal?: AbortSignal): Promise<Agent[]> {
  return apiRequest<Agent[]>('/agents', { signal });
}

export function getAgent(id: string, signal?: AbortSignal): Promise<Agent> {
  return apiRequest<Agent>(`/agents/${id}`, { signal });
}

export function getCampaigns(signal?: AbortSignal): Promise<Campaign[]> {
  return apiRequest<Campaign[]>('/campaigns', { signal });
}

export function getProducts(signal?: AbortSignal): Promise<Product[]> {
  return apiRequest<Product[]>('/products', { signal });
}

export function createAgent(input: CreateAgentInput): Promise<Agent> {
  return apiRequest<Agent>('/agents', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateAgent(id: string, input: UpdateAgentInput): Promise<Agent> {
  return apiRequest<Agent>(`/agents/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function updateAgentStatus(id: string, status: AgentStatus): Promise<Agent> {
  return apiRequest<Agent>(`/agents/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}
