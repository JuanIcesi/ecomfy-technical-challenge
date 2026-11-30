import {
  ChevronDown,
  CircleAlert,
  ExternalLink,
  PhoneOff,
  RadioTower,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CallStatusBadge } from '../components/CallStatusBadge';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { getCampaigns, getProducts } from '../services/agents';
import { cancelCall, simulateIncomingCall } from '../services/calls';
import { createRealtimeSocket } from '../services/realtime';
import type { Campaign, Product } from '../types/agents';
import type {
  IncomingCallInput,
  IncomingCallResponse,
} from '../types/calls';
import { shortId } from '../utils/format';

const phonePattern = /^\+[1-9]\d{7,14}$/;

export function SimulatorPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [originNumber, setOriginNumber] = useState('+12025550142');
  const [campaignId, setCampaignId] = useState('');
  const [productId, setProductId] = useState('');
  const [currentRequest, setCurrentRequest] = useState<IncomingCallInput | null>(null);
  const [result, setResult] = useState<IncomingCallResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([getCampaigns(), getProducts()])
      .then(([campaignData, productData]) => {
        if (!active) return;
        const activeCampaigns = campaignData.filter((campaign) => campaign.isActive);
        const activeProducts = productData.filter((product) => product.isActive);
        setCampaigns(activeCampaigns);
        setProducts(activeProducts);
        setCampaignId((current) => current || activeCampaigns[0]?.id || '');
        setProductId((current) => current || activeProducts[0]?.id || '');
      })
      .catch((loadError: unknown) => {
        if (active) {
          setCatalogError(
            loadError instanceof Error ? loadError.message : 'Unable to load simulator options.',
          );
        }
      })
      .finally(() => {
        if (active) setCatalogLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    const socket = createRealtimeSocket();
    socket.on('connect', () => setRealtimeConnected(true));
    socket.on('disconnect', () => setRealtimeConnected(false));
    socket.on('call:updated', (call) => {
      setResult((current) =>
        current?.call.id === call.id ? { ...current, call } : current,
      );
    });
    socket.connect();

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);

  const selectedCampaign = useMemo(
    () => campaigns.find((campaign) => campaign.id === campaignId),
    [campaignId, campaigns],
  );
  const selectedProduct = useMemo(
    () => products.find((product) => product.id === productId),
    [productId, products],
  );

  async function sendSimulation(request: IncomingCallInput): Promise<void> {
    setSubmitting(true);
    setError(null);
    try {
      const response = await simulateIncomingCall(request);
      setResult(response);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to simulate the incoming call.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!phonePattern.test(originNumber.trim())) {
      setValidationError('Use an E.164 phone number such as +12025550142.');
      return;
    }
    if (!campaignId || !productId) {
      setValidationError('Select an active campaign and product.');
      return;
    }

    setValidationError(null);
    const request: IncomingCallInput = {
      externalEventId: crypto.randomUUID(),
      externalCallId: crypto.randomUUID(),
      originNumber: originNumber.trim(),
      campaignId,
      productId,
    };
    setCurrentRequest(request);
    void sendSimulation(request);
  }

  async function handleCancel(): Promise<void> {
    if (!result) return;
    setCanceling(true);
    setError(null);
    try {
      const call = await cancelCall(result.call.id);
      setResult((current) => (current ? { ...current, call } : current));
    } catch (cancelError) {
      setError(
        cancelError instanceof Error ? cancelError.message : 'Unable to cancel the call.',
      );
    } finally {
      setCanceling(false);
    }
  }

  function startNewSimulation(): void {
    setCurrentRequest(null);
    setResult(null);
    setError(null);
    setValidationError(null);
  }

  if (catalogLoading) return <LoadingState label="Loading simulator options" />;

  if (catalogError) {
    return (
      <ErrorState
        message={catalogError}
        onRetry={() => {
          setCatalogLoading(true);
          setCatalogError(null);
          setRefreshKey((current) => current + 1);
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-blue-600">Demonstration tool</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
          Call Simulator
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 sm:text-base">
          Send an incoming-call webhook through the real distribution API and demonstrate idempotency.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(360px,0.8fr)]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-600">
              <RadioTower className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">Incoming call webhook</h2>
              <p className="mt-1 text-sm text-slate-500">
                A request keeps its external identifiers until you start a new simulation.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label htmlFor="origin-number" className="text-sm font-semibold text-slate-700">
                Origin phone number
              </label>
              <input
                id="origin-number"
                value={originNumber}
                onChange={(event) => setOriginNumber(event.target.value)}
                disabled={currentRequest !== null}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm shadow-sm disabled:bg-slate-50"
                placeholder="+12025550142"
              />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <SelectField
                id="simulator-campaign"
                label="Campaign"
                value={campaignId}
                disabled={currentRequest !== null}
                onChange={setCampaignId}
                options={campaigns.map((campaign) => ({
                  value: campaign.id,
                  label: campaign.name,
                }))}
              />
              <SelectField
                id="simulator-product"
                label="Product"
                value={productId}
                disabled={currentRequest !== null}
                onChange={setProductId}
                options={products.map((product) => ({
                  value: product.id,
                  label: product.name,
                }))}
              />
            </div>

            {validationError && <p className="text-sm font-medium text-red-600">{validationError}</p>}
            {error && (
              <div className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700" role="alert">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            {!currentRequest ? (
              <button
                type="submit"
                disabled={submitting || campaigns.length === 0 || products.length === 0}
                className="w-full rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {submitting ? 'Sending webhook' : 'Simulate Incoming Call'}
              </button>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void sendSimulation(currentRequest)}
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-300 bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-60"
                >
                  <RotateCcw className="h-4 w-4" />
                  {submitting ? 'Resending' : 'Resend same webhook'}
                </button>
                <button
                  type="button"
                  onClick={startNewSimulation}
                  disabled={submitting || canceling}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  New simulation
                </button>
              </div>
            )}
          </form>

          {currentRequest && (
            <div className="mt-5 rounded-xl bg-slate-50 p-4 text-xs text-slate-600">
              <p className="font-semibold text-slate-700">Idempotency identifiers</p>
              <p className="mt-2 break-all font-mono">Event: {currentRequest.externalEventId}</p>
              <p className="mt-1 break-all font-mono">External call: {currentRequest.externalCallId}</p>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-bold text-slate-900">Latest simulation</h2>
            <span className={`text-xs font-semibold ${realtimeConnected ? 'text-emerald-600' : 'text-slate-500'}`}>
              {realtimeConnected ? 'Live updates connected' : 'Live updates interrupted'}
            </span>
          </div>

          {result ? (
            <div className="mt-5 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <CallStatusBadge status={result.call.status} />
                {result.duplicate && (
                  <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">
                    Duplicate webhook
                  </span>
                )}
              </div>
              <dl className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                <ResultItem label="Call ID" value={shortId(result.call.id)} mono />
                <ResultItem label="Origin" value={result.call.originNumber} />
                <ResultItem label="Campaign" value={result.call.campaign.name} />
                <ResultItem label="Product" value={result.call.product.name} />
                <ResultItem label="Offers created" value={String(result.call.offerCount)} />
                <ResultItem label="Webhook" value={result.duplicate ? 'Previously processed' : 'Created'} />
              </dl>
              <div className="grid gap-3 sm:grid-cols-2">
                <Link
                  to={`/calls/${result.call.id}`}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink className="h-4 w-4" />
                  Open details
                </Link>
                <button
                  type="button"
                  onClick={() => void handleCancel()}
                  disabled={canceling || ['COMPLETED', 'CANCELED', 'FAILED'].includes(result.call.status)}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  <PhoneOff className="h-4 w-4" />
                  {canceling ? 'Canceling' : 'Prospect hung up'}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5 grid min-h-72 place-items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <div>
                <RefreshCw className="mx-auto h-7 w-7 text-slate-400" />
                <p className="mt-3 text-sm font-semibold text-slate-700">No simulation submitted</p>
                <p className="mt-1 text-sm text-slate-500">
                  Results will come from the backend after a webhook is accepted.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      {selectedCampaign && selectedProduct && (
        <p className="text-xs text-slate-500">
          Current selection: {selectedCampaign.name} · {selectedProduct.name}
        </p>
      )}
    </div>
  );
}

interface SelectFieldProps {
  id: string;
  label: string;
  value: string;
  disabled: boolean;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}

function SelectField({ id, label, value, disabled, options, onChange }: SelectFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-slate-700">{label}</label>
      <div className="relative mt-2">
        <select
          id={id}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="w-full appearance-none rounded-lg border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm shadow-sm disabled:bg-slate-50"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
      </div>
    </div>
  );
}

function ResultItem({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className={`mt-1 text-sm font-semibold text-slate-800 ${mono ? 'font-mono' : ''}`}>{value}</dd>
    </div>
  );
}
