import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCalls } from '../services/calls';
import { createRealtimeSocket } from '../services/realtime';
import { FakeSocket } from '../test/FakeSocket';
import { callFixture } from '../test/phase3Fixtures';
import { CallsPage } from './CallsPage';

vi.mock('../services/calls');
vi.mock('../services/realtime');

describe('CallsPage', () => {
  let socket: FakeSocket;

  beforeEach(() => {
    vi.clearAllMocks();
    socket = new FakeSocket();
    vi.mocked(createRealtimeSocket).mockReturnValue(socket as never);
    vi.mocked(getCalls).mockResolvedValue([callFixture]);
  });

  it('renders backend calls and applies search filters', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><CallsPage /></MemoryRouter>);

    expect(await screen.findByText('+12025550142')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Search calls'), 'not-present');
    expect(screen.getByText('No calls match these filters')).toBeInTheDocument();
  });

  it('updates an existing call from Socket.IO', async () => {
    render(<MemoryRouter><CallsPage /></MemoryRouter>);
    expect(await screen.findByText('+12025550142')).toBeInTheDocument();

    act(() => socket.trigger('call:updated', { ...callFixture, status: 'ASSIGNED' }));

    expect((await screen.findAllByText('ASSIGNED')).length).toBe(2);
    expect(screen.getAllByText('RINGING')).toHaveLength(1);
  });
});
