import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCalls } from '../services/calls';
import { getOverviewMetrics } from '../services/metrics';
import { createRealtimeSocket } from '../services/realtime';
import { FakeSocket } from '../test/FakeSocket';
import { callFixture, metricsFixture } from '../test/phase3Fixtures';
import { OverviewPage } from './OverviewPage';

vi.mock('../services/calls');
vi.mock('../services/metrics');
vi.mock('../services/realtime');

const health = {
  status: 'operational' as const,
  lastCheckedAt: new Date('2026-11-30T15:00:00.000Z'),
  retry: vi.fn(),
};

function renderPage() {
  return render(
    <MemoryRouter>
      <Routes>
        <Route element={<Outlet context={{ health }} />}>
          <Route index element={<OverviewPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('OverviewPage', () => {
  let socket: FakeSocket;

  beforeEach(() => {
    vi.clearAllMocks();
    socket = new FakeSocket();
    vi.mocked(createRealtimeSocket).mockReturnValue(socket as never);
    vi.mocked(getCalls).mockResolvedValue([callFixture]);
    vi.mocked(getOverviewMetrics).mockResolvedValue(metricsFixture);
  });

  it('renders real backend metrics and refreshes when metrics change', async () => {
    renderPage();
    expect(await screen.findByText('+12025550142')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();

    vi.mocked(getOverviewMetrics).mockResolvedValue({ ...metricsFixture, incomingCalls: 5 });
    act(() => socket.trigger('metrics:updated', { changed: true }));

    await waitFor(() => expect(getOverviewMetrics).toHaveBeenCalledTimes(2), { timeout: 1500 });
    expect(await screen.findByText('5')).toBeInTheDocument();
  });
});
