import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';

describe('App navigation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('navigates between the overview, agents, and future pages', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: string | URL | Request) => {
        const url = String(input);
        const payload = url.endsWith('/health')
          ? { status: 'ok', database: 'connected' }
          : [];

        return Promise.resolve(
          new Response(JSON.stringify(payload), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }),
    );

    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Overview', level: 1 }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Agents' }));
    expect(
      await screen.findByRole('heading', { name: 'Agents', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('No agents yet')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Calls' }));
    expect(
      await screen.findByRole('heading', { name: 'Calls', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Not available in this phase')).toBeInTheDocument();
  });
});
