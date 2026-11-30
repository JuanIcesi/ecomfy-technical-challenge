import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, getHealth } from './api';

describe('apiRequest', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses array validation messages returned by the backend', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            statusCode: 400,
            message: ['Email must be valid.', 'Campaign does not exist.'],
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    await expect(apiRequest('/agents')).rejects.toMatchObject({
      message: 'Email must be valid. Campaign does not exist.',
      status: 400,
    });
  });

  it('preserves duplicate email messages and status codes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ statusCode: 409, message: 'Email already exists' }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    await expect(apiRequest('/agents')).rejects.toMatchObject({
      message: 'Email already exists',
      status: 409,
    });
  });

  it('returns a clear message when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Network error')));

    await expect(apiRequest('/agents')).rejects.toMatchObject({
      message: 'Unable to connect to the Ecomfy Connect API.',
    });
  });

  it('rejects unexpected health response shapes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ status: 'ok', database: 'disconnected' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    await expect(getHealth()).rejects.toMatchObject({
      message: 'The health endpoint returned an unexpected response.',
      status: 200,
    });
  });
});
