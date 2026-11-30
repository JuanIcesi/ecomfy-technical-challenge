import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAgent,
  getAgents,
  getCampaigns,
  getProducts,
  updateAgent,
  updateAgentStatus,
} from '../services/agents';
import type { Agent, Campaign, Product } from '../types/agents';
import { AgentsPage } from './AgentsPage';

vi.mock('../services/agents', () => ({
  createAgent: vi.fn(),
  getAgents: vi.fn(),
  getCampaigns: vi.fn(),
  getProducts: vi.fn(),
  updateAgent: vi.fn(),
  updateAgentStatus: vi.fn(),
}));

const campaigns: Campaign[] = [
  {
    id: 'campaign-1',
    name: 'US East',
    description: 'East region campaign',
    isActive: true,
  },
  {
    id: 'campaign-2',
    name: 'US West',
    description: null,
    isActive: true,
  },
];

const products: Product[] = [
  {
    id: 'product-1',
    name: 'Health Insurance',
    description: null,
    isActive: true,
  },
  {
    id: 'product-2',
    name: 'Life Insurance',
    description: null,
    isActive: true,
  },
];

const agents: Agent[] = [
  {
    id: 'agent-1',
    name: 'James Wilson',
    email: 'james@example.com',
    status: 'AVAILABLE',
    isConnected: true,
    receivedCalls: 4,
    acceptedCalls: 2,
    campaigns: [{ id: 'campaign-1', name: 'US East' }],
    products: [{ id: 'product-1', name: 'Health Insurance' }],
    createdAt: '2026-11-30T15:00:00.000Z',
    updatedAt: '2026-11-30T15:00:00.000Z',
  },
  {
    id: 'agent-2',
    name: 'Morgan Lee',
    email: 'morgan@example.com',
    status: 'BUSY',
    isConnected: false,
    receivedCalls: 3,
    acceptedCalls: 1,
    campaigns: [{ id: 'campaign-2', name: 'US West' }],
    products: [{ id: 'product-2', name: 'Life Insurance' }],
    createdAt: '2026-11-30T15:00:00.000Z',
    updatedAt: '2026-11-30T15:00:00.000Z',
  },
];

describe('AgentsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAgents).mockResolvedValue(agents);
    vi.mocked(getCampaigns).mockResolvedValue(campaigns);
    vi.mocked(getProducts).mockResolvedValue(products);
  });

  it('renders real agent results and filters by search and status', async () => {
    const user = userEvent.setup();
    render(<AgentsPage />);

    expect(await screen.findByText('James Wilson')).toBeInTheDocument();
    expect(screen.getByText('Morgan Lee')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Search agents'), 'james@example.com');
    expect(screen.getByText('James Wilson')).toBeInTheDocument();
    expect(screen.queryByText('Morgan Lee')).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText('Search agents'));
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'BUSY');
    expect(screen.queryByText('James Wilson')).not.toBeInTheDocument();
    expect(screen.getByText('Morgan Lee')).toBeInTheDocument();
  });

  it('adds an agent only after the create request resolves', async () => {
    const user = userEvent.setup();
    let resolveCreate: ((agent: Agent) => void) | undefined;
    const createdAgent: Agent = {
      ...agents[0],
      id: 'agent-3',
      name: 'Taylor Smith',
      email: 'taylor@example.com',
      status: 'OFFLINE',
      campaigns: [],
      products: [],
    };
    vi.mocked(createAgent).mockReturnValue(
      new Promise((resolve) => {
        resolveCreate = resolve;
      }),
    );

    render(<AgentsPage />);
    await screen.findByText('James Wilson');
    await user.click(screen.getByRole('button', { name: 'Add Agent' }));
    await user.type(screen.getByLabelText('Full Name'), 'Taylor Smith');
    await user.type(screen.getByLabelText('Email'), 'taylor@example.com');
    await user.click(screen.getByRole('button', { name: 'Create agent' }));

    expect(screen.getByRole('button', { name: 'Saving agent' })).toBeDisabled();
    expect(screen.queryByText('Taylor Smith')).not.toBeInTheDocument();

    resolveCreate?.(createdAgent);

    expect(await screen.findByText('Taylor Smith')).toBeInTheDocument();
    expect(createAgent).toHaveBeenCalledWith({
      name: 'Taylor Smith',
      email: 'taylor@example.com',
      status: 'OFFLINE',
      campaignIds: [],
      productIds: [],
    });
  });

  it('edits an agent and replaces the row with the confirmed response', async () => {
    const user = userEvent.setup();
    const updated = { ...agents[0], name: 'James W. Wilson' };
    vi.mocked(updateAgent).mockResolvedValue(updated);

    render(<AgentsPage />);
    await screen.findByText('James Wilson');
    await user.click(screen.getByRole('button', { name: 'Edit James Wilson' }));
    const nameInput = screen.getByLabelText('Full Name');
    await user.clear(nameInput);
    await user.type(nameInput, 'James W. Wilson');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('James W. Wilson')).toBeInTheDocument();
    expect(updateAgent).toHaveBeenCalledWith('agent-1', {
      name: 'James W. Wilson',
      email: 'james@example.com',
      campaignIds: ['campaign-1'],
      productIds: ['product-1'],
    });
  });

  it('updates status only with the response returned by the status endpoint', async () => {
    const user = userEvent.setup();
    vi.mocked(updateAgentStatus).mockResolvedValue({
      ...agents[0],
      status: 'BUSY',
    });

    render(<AgentsPage />);
    await screen.findByText('James Wilson');
    await user.selectOptions(
      screen.getByLabelText('Change status for James Wilson'),
      'BUSY',
    );

    await waitFor(() => {
      expect(updateAgentStatus).toHaveBeenCalledWith('agent-1', 'BUSY');
    });
    expect(await screen.findByText('James Wilson is now busy.')).toBeInTheDocument();
  });
});
