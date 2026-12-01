import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Header } from './Header';

describe('Header', () => {
  it('keeps the compact system status accessible without forcing its mobile label visible', () => {
    render(<Header systemStatus="operational" onOpenNavigation={vi.fn()} />);

    expect(screen.getByRole('status', { name: 'All systems operational' })).toBeInTheDocument();
    expect(screen.getByText('All systems operational')).toHaveClass(
      'sr-only',
      'sm:not-sr-only',
    );
  });
});
