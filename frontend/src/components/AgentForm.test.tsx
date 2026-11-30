import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AgentForm } from './AgentForm';

const campaigns = [
  {
    id: 'campaign-1',
    name: 'US East',
    description: 'East region campaign',
    isActive: true,
  },
];

const products = [
  {
    id: 'product-1',
    name: 'Health Insurance',
    description: 'Health insurance vertical',
    isActive: true,
  },
];

describe('AgentForm', () => {
  it('validates required fields and submits selected associations', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(
      <AgentForm
        agent={null}
        campaigns={campaigns}
        products={products}
        submitting={false}
        submitError={null}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Create agent' }));

    expect(screen.getByText('Full name is required.')).toBeInTheDocument();
    expect(screen.getByText('Email is required.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Full Name'), 'James Wilson');
    await user.type(screen.getByLabelText('Email'), 'james@example.com');
    await user.selectOptions(screen.getByLabelText('Initial Status'), 'AVAILABLE');
    await user.click(screen.getByLabelText('US East'));
    await user.click(screen.getByLabelText('Health Insurance'));
    await user.click(screen.getByRole('button', { name: 'Create agent' }));

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'James Wilson',
      email: 'james@example.com',
      status: 'AVAILABLE',
      campaignIds: ['campaign-1'],
      productIds: ['product-1'],
    });
  });
});
