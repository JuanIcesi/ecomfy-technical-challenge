import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCampaigns, getProducts } from '../services/agents';
import { cancelCall, simulateIncomingCall } from '../services/calls';
import { createRealtimeSocket } from '../services/realtime';
import { FakeSocket } from '../test/FakeSocket';
import { callFixture } from '../test/phase3Fixtures';
import { SimulatorPage } from './SimulatorPage';

vi.mock('../services/agents');
vi.mock('../services/calls');
vi.mock('../services/realtime');

const eventId = '10000000-0000-4000-8000-000000000001';
const externalCallId = '10000000-0000-4000-8000-000000000002';

describe('SimulatorPage', () => {
  let socket: FakeSocket;

  beforeEach(() => {
    vi.clearAllMocks();
    socket = new FakeSocket();
    vi.mocked(createRealtimeSocket).mockReturnValue(socket as never);
    vi.mocked(getCampaigns).mockResolvedValue([
      { id: 'campaign-1', name: 'US East', description: null, isActive: true },
    ]);
    vi.mocked(getProducts).mockResolvedValue([
      { id: 'product-1', name: 'Health Insurance', description: null, isActive: true },
    ]);
    vi.mocked(simulateIncomingCall).mockResolvedValue({
      duplicate: false,
      call: callFixture,
    });
    vi.mocked(cancelCall).mockResolvedValue({ ...callFixture, status: 'CANCELED' });
    vi.spyOn(globalThis.crypto, 'randomUUID')
      .mockReturnValueOnce(eventId)
      .mockReturnValueOnce(externalCallId);
  });

  it('generates identifiers once and resends the exact same webhook', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><SimulatorPage /></MemoryRouter>);

    await user.click(await screen.findByRole('button', { name: 'Simulate Incoming Call' }));

    await waitFor(() => expect(simulateIncomingCall).toHaveBeenCalledTimes(1));
    const firstPayload = vi.mocked(simulateIncomingCall).mock.calls[0][0];
    expect(firstPayload).toEqual({
      externalEventId: eventId,
      externalCallId,
      originNumber: '+12025550142',
      campaignId: 'campaign-1',
      productId: 'product-1',
    });

    await user.click(screen.getByRole('button', { name: 'Resend same webhook' }));
    await waitFor(() => expect(simulateIncomingCall).toHaveBeenCalledTimes(2));
    expect(vi.mocked(simulateIncomingCall).mock.calls[1][0]).toEqual(firstPayload);
    expect(globalThis.crypto.randomUUID).toHaveBeenCalledTimes(2);
  });

  it('cancels the backend call without creating a local replacement', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><SimulatorPage /></MemoryRouter>);

    await user.click(await screen.findByRole('button', { name: 'Simulate Incoming Call' }));
    await user.click(await screen.findByRole('button', { name: 'Prospect hung up' }));

    expect(cancelCall).toHaveBeenCalledWith(callFixture.id);
    expect(await screen.findByText('CANCELED')).toBeInTheDocument();
  });
});
