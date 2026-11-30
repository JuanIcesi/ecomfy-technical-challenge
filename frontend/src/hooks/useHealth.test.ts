import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useHealth } from './useHealth';

function healthResponse(
  statusCode: number,
  payload: { status: 'ok' | 'error'; database: 'connected' | 'disconnected' },
): Response {
  return new Response(JSON.stringify(payload), {
    status: statusCode,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('useHealth', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reports an operational system for a connected database', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        healthResponse(200, { status: 'ok', database: 'connected' }),
      ),
    );

    const { result } = renderHook(() => useHealth());

    await waitFor(() => expect(result.current.status).toBe('operational'));
  });

  it('reports only the database as unavailable for the contractual 503', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        healthResponse(503, { status: 'error', database: 'disconnected' }),
      ),
    );

    const { result } = renderHook(() => useHealth());

    await waitFor(() =>
      expect(result.current.status).toBe('database-unavailable'),
    );
  });

  it('reports the backend as unavailable when it cannot connect', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Network error')));

    const { result } = renderHook(() => useHealth());

    await waitFor(() =>
      expect(result.current.status).toBe('backend-unavailable'),
    );
  });

  it('recovers after a failed connection when refreshed', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockRejectedValueOnce(new TypeError('Network error'))
        .mockResolvedValueOnce(
          healthResponse(200, { status: 'ok', database: 'connected' }),
        ),
    );

    const { result } = renderHook(() => useHealth());

    await waitFor(() =>
      expect(result.current.status).toBe('backend-unavailable'),
    );

    act(() => result.current.refresh());

    expect(result.current.status).toBe('checking');
    await waitFor(() => expect(result.current.status).toBe('operational'));
  });
});
