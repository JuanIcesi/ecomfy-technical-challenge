import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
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

  it('manages focus and keyboard navigation while open', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <AgentForm
        agent={null}
        campaigns={campaigns}
        products={products}
        submitting={false}
        submitError={null}
        onClose={onClose}
        onSubmit={vi.fn()}
      />,
    );

    await waitFor(() => expect(screen.getByLabelText('Full Name')).toHaveFocus());

    const closeButton = screen.getByRole('button', { name: 'Close agent form' });
    const submitButton = screen.getByRole('button', { name: 'Create agent' });

    submitButton.focus();
    await user.tab();
    expect(closeButton).toHaveFocus();

    await user.tab({ shift: true });
    expect(submitButton).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('does not close with Escape while submitting', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <AgentForm
        agent={null}
        campaigns={campaigns}
        products={products}
        submitting
        submitError={null}
        onClose={onClose}
        onSubmit={vi.fn()}
      />,
    );

    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('restores focus to the control that opened the dialog', async () => {
    const user = userEvent.setup();

    function FormHarness() {
      const [open, setOpen] = useState(false);

      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open agent form
          </button>
          {open && (
            <AgentForm
              agent={null}
              campaigns={campaigns}
              products={products}
              submitting={false}
              submitError={null}
              onClose={() => setOpen(false)}
              onSubmit={vi.fn()}
            />
          )}
        </>
      );
    }

    render(<FormHarness />);
    const opener = screen.getByRole('button', { name: 'Open agent form' });

    await user.click(opener);
    await waitFor(() => expect(screen.getByLabelText('Full Name')).toHaveFocus());
    await user.keyboard('{Escape}');

    expect(opener).toHaveFocus();
  });
});
