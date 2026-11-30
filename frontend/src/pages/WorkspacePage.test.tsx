import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../services/api';
import { getAgent, getAgents, updateAgentStatus } from '../services/agents';
import {
  acceptCall,
  endCall,
  getAgentActiveCall,
  getAgentOffers,
  rejectCall,
} from '../services/calls';
import { createRealtimeSocket } from '../services/realtime';
import { FakeSocket } from '../test/FakeSocket';
import {
  agentFixture,
  callFixture,
  offerFixture,
  secondAgentFixture,
} from '../test/phase3Fixtures';
import type { CallResponse } from '../types/calls';
import { WorkspacePage } from './WorkspacePage';

vi.mock('../services/agents');
vi.mock('../services/calls');
vi.mock('../services/realtime');

function assignedCall(): CallResponse {
  return {
    ...callFixture,
    status: 'ASSIGNED',
    winnerAgent: { id: agentFixture.id, name: agentFixture.name },
    assignedAt: '2026-11-30T15:00:03.000Z',
    assignmentTimeMs: 3000,
  };
}

function renderWorkspace(agentId = agentFixture.id) {
  return render(
    <MemoryRouter initialEntries={[`/workspace?agentId=${agentId}`]}>
      <WorkspacePage />
    </MemoryRouter>,
  );
}

describe('WorkspacePage', () => {
  let socket: FakeSocket;

  beforeEach(() => {
    vi.clearAllMocks();
    socket = new FakeSocket();
    vi.mocked(createRealtimeSocket).mockReturnValue(socket as never);
    vi.mocked(getAgents).mockResolvedValue([agentFixture, secondAgentFixture]);
    vi.mocked(getAgent).mockImplementation(async (id) =>
      id === secondAgentFixture.id ? secondAgentFixture : agentFixture,
    );
    vi.mocked(getAgentOffers).mockResolvedValue([offerFixture]);
    vi.mocked(getAgentActiveCall).mockResolvedValue(null);
    vi.mocked(updateAgentStatus).mockResolvedValue(agentFixture);
    vi.mocked(rejectCall).mockResolvedValue(callFixture);
    vi.mocked(endCall).mockResolvedValue({ ...assignedCall(), status: 'COMPLETED' });
  });

  it('shows offers and waits for server confirmation before displaying an assignment', async () => {
    let resolveAccept!: (call: CallResponse) => void;
    vi.mocked(acceptCall).mockReturnValue(
      new Promise((resolve) => {
        resolveAccept = resolve;
      }),
    );
    const user = userEvent.setup();
    renderWorkspace();

    await user.click(await screen.findByRole('button', { name: 'Accept' }));
    expect(screen.queryByText('Active call')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Processing' })).toBeDisabled();

    await act(async () => {
      vi.mocked(getAgentActiveCall).mockResolvedValue(assignedCall());
      resolveAccept(assignedCall());
    });

    expect(await screen.findByText('Active call')).toBeInTheDocument();
    expect(screen.getByText('Call accepted. This agent won the assignment.')).toBeInTheDocument();
  });

  it('refreshes state after an HTTP 409 conflict', async () => {
    vi.mocked(acceptCall).mockRejectedValue(new ApiError('Conflict', 409));
    const user = userEvent.setup();
    renderWorkspace();

    await user.click(await screen.findByRole('button', { name: 'Accept' }));

    expect(
      await screen.findByText('This call is no longer available. Agent state has been refreshed.'),
    ).toBeInTheDocument();
    expect(getAgentActiveCall).toHaveBeenCalledTimes(3);
  });

  it('rejects offers, removes canceled offers, and ends an active call', async () => {
    const user = userEvent.setup();
    vi.mocked(getAgentActiveCall).mockResolvedValue(assignedCall());
    renderWorkspace();

    await user.click(await screen.findByRole('button', { name: 'Reject' }));
    expect(rejectCall).toHaveBeenCalledWith(callFixture.id, agentFixture.id);
    expect(await screen.findByText('0 pending')).toBeInTheDocument();

    act(() => socket.trigger('call:offered', offerFixture));
    expect(await screen.findByText('1 pending')).toBeInTheDocument();
    act(() => socket.trigger('offer:updated', {
      id: offerFixture.id,
      callId: callFixture.id,
      agentId: agentFixture.id,
      status: 'CANCELED',
    }));
    expect(await screen.findByText('0 pending')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'End Call' }));
    expect(endCall).toHaveBeenCalledWith(callFixture.id, agentFixture.id);
    expect(await screen.findByText('Call ended successfully.')).toBeInTheDocument();
  });

  it('re-identifies and recovers server state after reconnection', async () => {
    renderWorkspace();
    await screen.findByText('Session identified');
    const callsBeforeReconnect = vi.mocked(getAgentActiveCall).mock.calls.length;

    act(() => socket.trigger('disconnect'));
    expect(screen.getByText(/temporarily interrupted/i)).toBeInTheDocument();
    act(() => socket.trigger('connect'));

    await waitFor(() => expect(socket.joinCount).toBe(2));
    await waitFor(() =>
      expect(getAgentActiveCall).toHaveBeenCalledTimes(callsBeforeReconnect + 1),
    );
    expect(await screen.findByText('Session identified')).toBeInTheDocument();
  });

  it('cleans old listeners and identity when the selected agent changes', async () => {
    const secondSocket = new FakeSocket();
    vi.mocked(createRealtimeSocket)
      .mockReturnValueOnce(socket as never)
      .mockReturnValueOnce(secondSocket as never);
    const user = userEvent.setup();
    renderWorkspace();
    await screen.findByText('Session identified');

    await user.selectOptions(screen.getByLabelText('Agent session'), secondAgentFixture.id);

    await waitFor(() => expect(socket.disconnectCount).toBe(1));
    expect(socket.listenerCount('call:offered')).toBe(0);
    expect(await screen.findByRole('heading', { name: secondAgentFixture.name })).toBeInTheDocument();
    await waitFor(() => expect(secondSocket.joinCount).toBe(1));
  });
});
