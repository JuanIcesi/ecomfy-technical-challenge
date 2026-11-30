import type { Agent } from '../types/agents';
import type { CallOffer, CallResponse, OverviewMetrics } from '../types/calls';

export const agentFixture: Agent = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'James Wilson',
  email: 'james@example.com',
  status: 'AVAILABLE',
  campaigns: [{ id: 'campaign-1', name: 'US East' }],
  products: [{ id: 'product-1', name: 'Health Insurance' }],
  isConnected: true,
  receivedCalls: 2,
  acceptedCalls: 1,
  createdAt: '2026-11-30T15:00:00.000Z',
  updatedAt: '2026-11-30T15:00:00.000Z',
};

export const secondAgentFixture: Agent = {
  ...agentFixture,
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Sarah Miller',
  email: 'sarah@example.com',
};

export const callFixture: CallResponse = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  externalCallId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  originNumber: '+12025550142',
  campaign: { id: 'campaign-1', name: 'US East' },
  product: { id: 'product-1', name: 'Health Insurance' },
  status: 'RINGING',
  winnerAgent: null,
  receivedAt: '2026-11-30T15:00:00.000Z',
  ringingAt: '2026-11-30T15:00:01.000Z',
  expiresAt: '2099-11-30T15:00:20.000Z',
  assignedAt: null,
  connectedAt: null,
  endedAt: null,
  assignmentTimeMs: null,
  ringingTimeMs: null,
  connectionTimeMs: null,
  failureReason: null,
  offerCount: 1,
};

export const offerFixture: CallOffer = {
  id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  agentId: agentFixture.id,
  status: 'PENDING',
  offeredAt: '2026-11-30T15:00:01.000Z',
  respondedAt: null,
  call: callFixture,
};

export const metricsFixture: OverviewMetrics = {
  incomingCalls: 4,
  ringingCalls: 1,
  assignedCalls: 2,
  unansweredCalls: 1,
  completedCalls: 1,
  canceledCalls: 0,
  failedCalls: 0,
  totalAgents: 2,
  availableAgents: 1,
  busyAgents: 1,
  offlineAgents: 0,
  averageAssignmentTimeMs: 1200,
  averageRingingTimeMs: 800,
  averageConnectionTimeMs: 900,
};
