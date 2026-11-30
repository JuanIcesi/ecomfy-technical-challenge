import { ChevronDown, CircleAlert, LoaderCircle, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  Agent,
  AgentStatus,
  Campaign,
  Product,
} from '../types/agents';

export interface AgentFormValues {
  name: string;
  email: string;
  status: AgentStatus;
  campaignIds: string[];
  productIds: string[];
}

interface AgentFormProps {
  agent: Agent | null;
  campaigns: Campaign[];
  products: Product[];
  submitting: boolean;
  submitError: string | null;
  onClose: () => void;
  onSubmit: (values: AgentFormValues) => void;
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function AgentForm({
  agent,
  campaigns,
  products,
  submitting,
  submitError,
  onClose,
  onSubmit,
}: AgentFormProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<AgentFormValues>({
    name: agent?.name ?? '',
    email: agent?.email ?? '',
    status: agent?.status ?? 'OFFLINE',
    campaignIds: agent?.campaigns.map((campaign) => campaign.id) ?? [],
    productIds: agent?.products.map((product) => product.id) ?? [],
  });
  const [errors, setErrors] = useState<Partial<Record<'name' | 'email', string>>>({});

  const isEditing = agent !== null;
  const hasNoAssociations =
    values.campaignIds.length === 0 || values.productIds.length === 0;

  useEffect(() => {
    const previouslyFocused = document.activeElement;
    nameInputRef.current?.focus();

    return () => {
      if (previouslyFocused instanceof HTMLElement) {
        previouslyFocused.focus();
      }
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        if (!submitting) {
          event.preventDefault();
          onClose();
        }
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusableElements = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(focusableSelector),
      );
      const firstElement = focusableElements[0];
      const lastElement = focusableElements.at(-1);

      if (!firstElement || !lastElement) return;

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, submitting]);

  function toggleSelection(
    field: 'campaignIds' | 'productIds',
    id: string,
  ): void {
    setValues((current) => ({
      ...current,
      [field]: current[field].includes(id)
        ? current[field].filter((value) => value !== id)
        : [...current[field], id],
    }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const nextErrors: typeof errors = {};
    const name = values.name.trim();
    const email = values.email.trim();

    if (!name) nextErrors.name = 'Full name is required.';
    if (!email) nextErrors.email = 'Email is required.';
    else if (!emailPattern.test(email)) nextErrors.email = 'Enter a valid email address.';

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    onSubmit({ ...values, name, email });
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/50 px-4 py-6 sm:py-10">
      <div
        ref={dialogRef}
        className="mx-auto w-full max-w-2xl rounded-2xl bg-white shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="agent-form-title"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-5 sm:px-6">
          <div>
            <h2 id="agent-form-title" className="text-lg font-bold text-slate-950">
              {isEditing ? 'Edit agent' : 'Add agent'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {isEditing
                ? 'Update profile details and routing associations.'
                : 'Create a profile for a member of the routing team.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
            aria-label="Close agent form"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="space-y-6 px-5 py-6 sm:px-6">
            {submitError && (
              <div className="flex gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700" role="alert">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{submitError}</p>
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="agent-name" className="text-sm font-semibold text-slate-700">
                  Full Name
                </label>
                <input
                  ref={nameInputRef}
                  id="agent-name"
                  value={values.name}
                  onChange={(event) => {
                    setValues((current) => ({ ...current, name: event.target.value }));
                    setErrors((current) => ({ ...current, name: undefined }));
                  }}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'agent-name-error' : undefined}
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm placeholder:text-slate-400"
                  placeholder="James Wilson"
                  autoComplete="name"
                />
                {errors.name && (
                  <p id="agent-name-error" className="mt-1.5 text-xs font-medium text-red-600">
                    {errors.name}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="agent-email" className="text-sm font-semibold text-slate-700">
                  Email
                </label>
                <input
                  id="agent-email"
                  type="email"
                  value={values.email}
                  onChange={(event) => {
                    setValues((current) => ({ ...current, email: event.target.value }));
                    setErrors((current) => ({ ...current, email: undefined }));
                  }}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'agent-email-error' : undefined}
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-sm placeholder:text-slate-400"
                  placeholder="james@example.com"
                  autoComplete="email"
                />
                {errors.email && (
                  <p id="agent-email-error" className="mt-1.5 text-xs font-medium text-red-600">
                    {errors.email}
                  </p>
                )}
              </div>
            </div>

            {!isEditing && (
              <div>
                <label htmlFor="agent-status" className="text-sm font-semibold text-slate-700">
                  Initial Status
                </label>
                <div className="relative mt-2 max-w-xs">
                  <select
                    id="agent-status"
                    value={values.status}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        status: event.target.value as AgentStatus,
                      }))
                    }
                    className="w-full appearance-none rounded-lg border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 shadow-sm"
                  >
                    <option value="AVAILABLE">Available</option>
                    <option value="BUSY">Busy</option>
                    <option value="OFFLINE">Offline</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                </div>
              </div>
            )}

            <fieldset>
              <legend className="text-sm font-semibold text-slate-700">Campaigns</legend>
              <p className="mt-1 text-xs text-slate-500">Select every campaign this agent can receive.</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {campaigns.length === 0 ? (
                  <p className="text-sm text-slate-500">No campaigns are available.</p>
                ) : (
                  campaigns.map((campaign) => (
                    <label
                      key={campaign.id}
                      className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={values.campaignIds.includes(campaign.id)}
                        onChange={() => toggleSelection('campaignIds', campaign.id)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-blue-600"
                      />
                      <span>
                        <span className="block text-sm font-medium text-slate-800">{campaign.name}</span>
                        {!campaign.isActive && (
                          <span className="text-xs text-slate-500">Inactive</span>
                        )}
                      </span>
                    </label>
                  ))
                )}
              </div>
            </fieldset>

            <fieldset>
              <legend className="text-sm font-semibold text-slate-700">Products</legend>
              <p className="mt-1 text-xs text-slate-500">Select the products this agent supports.</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {products.length === 0 ? (
                  <p className="text-sm text-slate-500">No products are available.</p>
                ) : (
                  products.map((product) => (
                    <label
                      key={product.id}
                      className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={values.productIds.includes(product.id)}
                        onChange={() => toggleSelection('productIds', product.id)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-blue-600"
                      />
                      <span>
                        <span className="block text-sm font-medium text-slate-800">{product.name}</span>
                        {!product.isActive && (
                          <span className="text-xs text-slate-500">Inactive</span>
                        )}
                      </span>
                    </label>
                  ))
                )}
              </div>
            </fieldset>

            {hasNoAssociations && (
              <div className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-800">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  Agents can be saved without associations, but they will need at least one campaign and product to receive calls later.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {submitting ? 'Saving agent' : isEditing ? 'Save changes' : 'Create agent'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
